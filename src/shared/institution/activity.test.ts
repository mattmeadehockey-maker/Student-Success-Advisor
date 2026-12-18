import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { assignStudent } from "./assignments";
import { addTask } from "./tasks";
import { sendAnnouncement } from "./announcements";
import { approveStaff } from "./advisor-join";
import { activityFor } from "./activity";

let db: Db;
let inst: string;
let adv1: string;
let adv2: string;
let boss: string;
let s1: string;

function staff(name: string, role: "advisor" | "administrator" = "advisor", status?: "pending") {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.edu`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  addStaff(db, { institutionId: inst, accountId: r.accountId, role, ...(status ? { status } : {}) } as never);
  return r.accountId;
}

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  inst = createInstitution(db, "Record College")!.id;
  adv1 = staff("adv1");
  adv2 = staff("adv2");
  boss = staff("boss", "administrator");
  const code = createInvite(db, { label: "t", institutionId: inst }).code;
  const r = createAccount(
    db,
    { username: "s1", email: "s1@x.edu", passwordHash: "x" },
    { policy: "invite", inviteCode: code },
  );
  if (!r.ok) throw new Error("setup");
  s1 = r.studentId;
  assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: inst });
});

describe("advisor activity record", () => {
  it("records tasks and messages with who, which student and the words", () => {
    addTask(db, { studentId: s1, advisorAccountId: adv1, institutionId: inst, title: "Book the registrar" });
    sendAnnouncement(
      db,
      { accountId: adv1, institutionId: inst, role: "advisor" },
      { audience: "one_student", studentId: s1, body: "See me Friday" },
    );
    const rows = activityFor(db, inst);
    expect(rows.map((r) => [r.kind, r.who, r.student, r.text])).toEqual(
      expect.arrayContaining([
        ["task", "adv1", expect.any(String), "Book the registrar"],
        ["message", "adv1", expect.any(String), "To 1 student: See me Friday"],
      ]),
    );
  });

  it("an advisor's own view holds only their own entries", () => {
    addTask(db, { studentId: s1, advisorAccountId: adv1, institutionId: inst, title: "Mine" });
    expect(activityFor(db, inst, { accountId: adv1 })).toHaveLength(1);
    expect(activityFor(db, inst, { accountId: adv2 })).toEqual([]);
  });

  it("another institution's record is separate", () => {
    addTask(db, { studentId: s1, advisorAccountId: adv1, institutionId: inst, title: "Mine" });
    const other = createInstitution(db, "Other Record College")!.id;
    expect(activityFor(db, other)).toEqual([]);
  });

  it("a refused task leaves no record", () => {
    addTask(db, { studentId: s1, advisorAccountId: adv2, institutionId: inst, title: "Not mine" });
    expect(activityFor(db, inst)).toEqual([]);
  });

  it("records an approval of a staff member", () => {
    const r = createStaffAccount(db, { username: "new", email: "new@x.edu", passwordHash: "h", verified: true });
    if (!r.ok) throw new Error("setup");
    db.$client
      .prepare(
        "insert into institution_staff (account_id, institution_id, role, status) values (?, ?, 'advisor', 'pending')",
      )
      .run(r.accountId, inst);
    expect(approveStaff(db, inst, r.accountId, boss)).toMatchObject({ ok: true });
    expect(activityFor(db, inst).map((x) => [x.kind, x.who, x.text])).toEqual([
      ["approval", "boss", "Approved new@x.edu"],
    ]);
  });
});
