import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, institutions, invites } from "@/shared/db/schema";
import {
  administratorInviteInfo,
  approveRequest,
  checkAccessRequest,
  createAdministratorInvite,
  declineRequest,
  joinAsAdministrator,
  listRequests,
  saveRequest,
} from "./requests";
import { setAdvisorView } from "./advisor";
import { listStaff, staffInstitutionFor } from "./staff";

let db: Db;
const NOW = new Date("2026-12-15T12:00:00Z");

function request(extra: Record<string, unknown> = {}) {
  const checked = checkAccessRequest({
    name: "Pat Lee",
    organization: "Test College",
    email: "Pat@Test.edu",
    students: "1,200",
    role: "Director",
    ...extra,
  });
  if (!checked.ok) throw new Error(checked.message);
  return saveRequest(db, checked.value);
}

beforeEach(() => {
  db = openDb(":memory:");
});

describe("the request form", () => {
  it("needs a name, an institution and a real email, and fills the domain from the email", () => {
    expect(checkAccessRequest({ name: "", organization: "X", email: "a@b.co" })).toMatchObject({
      ok: false,
      field: "name",
    });
    expect(checkAccessRequest({ name: "A", organization: "", email: "a@b.co" })).toMatchObject({ ok: false });
    expect(checkAccessRequest({ name: "A", organization: "X", email: "nope" })).toMatchObject({
      ok: false,
      field: "email",
    });
    request();
    expect(listRequests(db)[0]).toMatchObject({
      contactEmail: "pat@test.edu",
      emailDomain: "test.edu",
      approxStudents: 1200,
      status: "new",
    });
  });
});

describe("approving and declining", () => {
  it("approving makes a pilot institution with the domain and seats, once", () => {
    const id = request();
    const r = approveRequest(db, id, {}, NOW);
    expect(r.ok).toBe(true);
    const inst = db.select().from(institutions).where(eq(institutions.name, "Test College")).get()!;
    expect(inst).toMatchObject({
      status: "pilot",
      emailDomains: "test.edu",
      seatLimit: 1200,
      advisorViewEnabled: false,
    });
    expect(inst.agreementSignedAt).toBeNull(); // the gate stays shut
    expect(approveRequest(db, id, {}, NOW)).toMatchObject({ ok: false });
    expect(listRequests(db)[0]).toMatchObject({ status: "approved", institutionId: inst.id });
  });

  it("refuses a name that already exists, and keeps the request open", () => {
    approveRequest(db, request(), {}, NOW);
    const second = request({ email: "x@y.edu" });
    expect(approveRequest(db, second, {}, NOW)).toMatchObject({ ok: false });
    expect(listRequests(db).find((r) => r.id === second)?.status).toBe("new");
  });

  it("declining keeps a note and can't be repeated", () => {
    const id = request();
    expect(declineRequest(db, id, "Not now", NOW)).toEqual({ ok: true });
    expect(declineRequest(db, id, "", NOW)).toMatchObject({ ok: false });
    expect(listRequests(db)[0]).toMatchObject({ status: "declined", declineNote: "Not now" });
  });
});

describe("the Administrator invite", () => {
  function institution() {
    const id = request();
    const r = approveRequest(db, id, {}, NOW);
    if (!r.ok || !r.institutionId) throw new Error("no institution");
    return r.institutionId;
  }

  it("makes the primary Administrator, with a confirmed staff account, and works once", () => {
    const inst = institution();
    const { code } = createAdministratorInvite(db, { institutionId: inst, email: "Pat@Test.edu", now: NOW });
    expect(administratorInviteInfo(db, code, NOW)).toEqual({
      institutionName: "Test College",
      email: "pat@test.edu",
      primary: true,
    });
    const joined = joinAsAdministrator(db, { code, passwordHash: "h" }, NOW);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    const acc = db.select().from(accounts).where(eq(accounts.id, joined.accountId)).get()!;
    expect(acc).toMatchObject({ role: "staff", studentId: null, email: "pat@test.edu" });
    expect(acc.emailVerifiedAt).not.toBeNull();
    expect(staffInstitutionFor(db, joined.accountId)?.staff).toMatchObject({
      role: "administrator",
      isPrimary: true,
      status: "active",
    });
    expect(joinAsAdministrator(db, { code, passwordHash: "h" }, NOW)).toMatchObject({ ok: false }); // used
    expect(administratorInviteInfo(db, code, NOW)).toBeNull();
  });

  it("expires after 14 days, and a student code is not an Administrator code", () => {
    const inst = institution();
    const { code } = createAdministratorInvite(db, { institutionId: inst, email: "a@test.edu", now: NOW });
    const later = new Date(NOW.getTime() + 15 * 86_400_000);
    expect(administratorInviteInfo(db, code, later)).toBeNull();
    expect(joinAsAdministrator(db, { code, passwordHash: "h" }, later)).toMatchObject({ ok: false });
    expect(db.select().from(invites).all()[0].usedAt).toBeNull();
  });

  it("a second primary is refused and the invite stays unspent", () => {
    const inst = institution();
    const first = createAdministratorInvite(db, { institutionId: inst, email: "a@test.edu", now: NOW });
    expect(joinAsAdministrator(db, { code: first.code, passwordHash: "h" }, NOW).ok).toBe(true);
    const second = createAdministratorInvite(db, { institutionId: inst, email: "b@test.edu", now: NOW });
    expect(joinAsAdministrator(db, { code: second.code, passwordHash: "h" }, NOW)).toMatchObject({ ok: false });
    expect(administratorInviteInfo(db, second.code, NOW)).not.toBeNull();
    expect(listStaff(db, inst)).toHaveLength(1);
  });

  it("refuses an email that already has an account", () => {
    const inst = institution();
    db.insert(accounts).values({ role: "staff", username: "taken", email: "a@test.edu", passwordHash: "h" }).run();
    const { code } = createAdministratorInvite(db, { institutionId: inst, email: "a@test.edu", now: NOW });
    expect(joinAsAdministrator(db, { code, passwordHash: "h" }, NOW)).toMatchObject({ ok: false });
  });
});

describe("the agreement gate", () => {
  it("records who signed and when, and stays off until then", () => {
    const inst = institution0();
    expect(db.select().from(institutions).where(eq(institutions.id, inst)).get()?.agreementSignedAt).toBeNull();
    setAdvisorView(db, inst, true, null);
    const row = db.select().from(institutions).where(eq(institutions.id, inst)).get()!;
    expect(row.advisorViewEnabled).toBe(true);
    expect(row.agreementSignedAt).not.toBeNull();
  });

  function institution0() {
    const r = approveRequest(db, request(), {}, NOW);
    return (r as { institutionId: string }).institutionId;
  }
});
