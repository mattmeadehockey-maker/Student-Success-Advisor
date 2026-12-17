import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, institutions } from "@/shared/db/schema";
import { createInstitution } from "./institutions";
import {
  administratorEmails,
  approveStaff,
  declineStaff,
  onInstitutionDomain,
  pendingStaff,
  requestAdvisorAccess,
} from "./advisor-join";
import { addStaff, staffInstitutionFor } from "./staff";
import { createStaffAccount } from "@/shared/auth/accounts";
import { usageByMonth } from "./ai-usage";
import { createInvite } from "@/shared/auth/invites";
import { createAccount } from "@/shared/auth/accounts";
import { recordUse } from "@/shared/usage/usage";

let db: Db;
let school: string;
const NOW = new Date("2026-12-15T12:00:00Z");

beforeEach(() => {
  db = openDb(":memory:");
  school = createInstitution(db, "Join College")!.id;
  db.update(institutions).set({ emailDomains: "join.edu" }).where(eq(institutions.id, school)).run();
});

describe("an advisor asking to join", () => {
  it("needs an address on the institution's domain", () => {
    expect(onInstitutionDomain(db, school, "Dana@Join.edu")).toBe(true);
    expect(
      requestAdvisorAccess(db, { institutionId: school, email: "dana@gmail.com", passwordHash: "h" }),
    ).toMatchObject({
      ok: false,
      field: "email",
    });
  });

  it("waits pending, sees nothing until approved, then is active", () => {
    const r = requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(db.select().from(accounts).where(eq(accounts.id, r.accountId)).get()).toMatchObject({
      role: "staff",
      studentId: null,
    });
    expect(staffInstitutionFor(db, r.accountId)?.staff.status).toBe("pending");
    expect(pendingStaff(db, school)).toHaveLength(1);
    const boss = createStaffAccount(db, { username: "boss", email: "boss@join.edu", passwordHash: "h" });
    if (!boss.ok) throw new Error("setup");
    const approved = approveStaff(db, school, r.accountId, boss.accountId, NOW);
    expect(approved).toMatchObject({ ok: true, email: "dana@join.edu" });
    expect(staffInstitutionFor(db, r.accountId)?.staff.status).toBe("active");
    expect(approveStaff(db, school, r.accountId, boss.accountId, NOW)).toMatchObject({ ok: false }); // already handled
  });

  it("another institution's Administrator cannot approve or decline", () => {
    const other = createInstitution(db, "Other College")!.id;
    const r = requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW);
    if (!r.ok) throw new Error("setup");
    expect(approveStaff(db, other, r.accountId, "x", NOW)).toMatchObject({ ok: false });
    expect(declineStaff(db, other, r.accountId)).toMatchObject({ ok: false });
    expect(pendingStaff(db, school)).toHaveLength(1);
  });

  it("declining deletes the account so the email is free again", () => {
    const r = requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW);
    if (!r.ok) throw new Error("setup");
    expect(declineStaff(db, school, r.accountId)).toMatchObject({ ok: true });
    expect(db.select().from(accounts).where(eq(accounts.email, "dana@join.edu")).get()).toBeUndefined();
    expect(requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW).ok).toBe(
      true,
    );
  });

  it("the same email twice is refused", () => {
    requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW);
    expect(
      requestAdvisorAccess(db, { institutionId: school, email: "dana@join.edu", passwordHash: "h" }, NOW),
    ).toMatchObject({ ok: false });
  });
});

describe("who hears about it", () => {
  it("only active Administrators of that institution", () => {
    const a = createStaffAccount(db, { username: "a", email: "a@join.edu", passwordHash: "h", verified: true });
    const b = createStaffAccount(db, { username: "b", email: "b@join.edu", passwordHash: "h", verified: true });
    if (!a.ok || !b.ok) throw new Error("setup");
    addStaff(db, { institutionId: school, accountId: a.accountId, role: "administrator", primary: true });
    addStaff(db, { institutionId: school, accountId: b.accountId, role: "advisor" });
    expect(administratorEmails(db, school)).toEqual(["a@join.edu"]);
  });
});

describe("AI usage by month", () => {
  it("counts only this institution's students, per month", () => {
    createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" }); // the first account is the setup owner
    const code = createInvite(db, { label: "t", institutionId: school, now: NOW }).code;
    const s = createAccount(
      db,
      { username: "s", email: "s@join.edu", passwordHash: "x" },
      { policy: "invite", inviteCode: code, now: NOW },
    );
    const loner = createAccount(
      db,
      { username: "l", email: "l@x.edu", passwordHash: "x" },
      { policy: "open", now: NOW },
    );
    if (!s.ok || !loner.ok) throw new Error("setup");
    recordUse(db, s.studentId, "school-ai", NOW);
    recordUse(db, s.studentId, "school-ai", NOW);
    recordUse(db, loner.studentId, "school-ai", NOW);
    const months = usageByMonth(db, school, 6, NOW);
    expect(months).toHaveLength(6);
    expect(months.at(-1)).toEqual({ month: "2026-12", requests: 2, students: 1 });
    expect(months[0]).toEqual({ month: "2026-07", requests: 0, students: 0 });
  });
});
