import { beforeEach, describe, expect, it } from "vitest";
import {
  createAccount,
  createStaffAccount,
  deleteAccountAndData,
  findSession,
  createSession,
} from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, institutionStaff, students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { createInstitution } from "./institutions";
import { addStaff, listStaff, removeStaff, staffInstitutionFor, staffRow } from "./staff";

let db: Db;
let a: string;
let b: string;

function staff(name: string) {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.test`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error(r.message);
  return r.accountId;
}

beforeEach(() => {
  db = openDb(":memory:");
  a = createInstitution(db, "College A")!.id;
  b = createInstitution(db, "College B")!.id;
});

describe("staff accounts", () => {
  it("have no student record, and a session says so (rule R1)", () => {
    const id = staff("dana");
    const row = db.select().from(accounts).where(eq(accounts.id, id)).get()!;
    expect(row).toMatchObject({ role: "staff", studentId: null });
    const info = findSession(db, createSession(db, id), new Date());
    expect(info).toMatchObject({ accountId: id, role: "staff", studentId: null });
  });

  it("a student account is never staff", () => {
    const made = createAccount(db, { username: "sam", email: "sam@x.test", passwordHash: "h" });
    if (!made.ok) throw new Error(made.message);
    expect(addStaff(db, { institutionId: a, accountId: made.accountId, role: "advisor" })).toMatchObject({ ok: false });
    expect(db.select().from(institutionStaff).all()).toHaveLength(0);
    expect(findSession(db, createSession(db, made.accountId), new Date())).toMatchObject({ role: "student" });
  });

  it("belong to one institution only (rule R4)", () => {
    const id = staff("dana");
    expect(addStaff(db, { institutionId: a, accountId: id, role: "advisor" })).toEqual({ ok: true });
    expect(addStaff(db, { institutionId: b, accountId: id, role: "advisor" })).toMatchObject({ ok: false });
    expect(staffInstitutionFor(db, id)?.institution.id).toBe(a);
    removeStaff(db, id);
    expect(addStaff(db, { institutionId: b, accountId: id, role: "advisor" })).toEqual({ ok: true });
    expect(staffInstitutionFor(db, id)?.institution.id).toBe(b);
  });

  it("allow exactly one primary Administrator per institution (rule R7)", () => {
    const first = staff("pat");
    const second = staff("quinn");
    expect(addStaff(db, { institutionId: a, accountId: first, role: "administrator", primary: true })).toEqual({
      ok: true,
    });
    expect(addStaff(db, { institutionId: a, accountId: second, role: "administrator", primary: true })).toMatchObject({
      ok: false,
    });
    expect(addStaff(db, { institutionId: a, accountId: second, role: "administrator" })).toEqual({ ok: true });
    // The database refuses it too, not just the code.
    expect(() =>
      db.update(institutionStaff).set({ isPrimary: true }).where(eq(institutionStaff.accountId, second)).run(),
    ).toThrow();
    // Only an Administrator can be primary.
    expect(addStaff(db, { institutionId: b, accountId: staff("ray"), role: "advisor", primary: true })).toMatchObject({
      ok: false,
    });
  });

  it("an Administrator may choose to advise; an advisor always does", () => {
    const admin = staff("pat");
    const adv = staff("dana");
    addStaff(db, { institutionId: a, accountId: admin, role: "administrator", primary: true });
    addStaff(db, { institutionId: a, accountId: adv, role: "advisor" });
    expect(staffRow(db, admin)?.advises).toBe(false);
    expect(staffRow(db, adv)?.advises).toBe(true);
    addStaff(db, { institutionId: a, accountId: admin, role: "administrator", primary: true, advises: true });
    expect(staffRow(db, admin)?.advises).toBe(true);
  });

  it("list only their own institution's people, and not the removed", () => {
    const x = staff("dana");
    const y = staff("eli");
    const z = staff("fay");
    addStaff(db, { institutionId: a, accountId: x, role: "advisor" });
    addStaff(db, { institutionId: a, accountId: y, role: "advisor" });
    addStaff(db, { institutionId: b, accountId: z, role: "advisor" });
    removeStaff(db, y);
    expect(listStaff(db, a).map((s) => s.username)).toEqual(["dana"]);
    expect(listStaff(db, b).map((s) => s.username)).toEqual(["fay"]);
  });

  it("can be deleted without touching any student", () => {
    const made = createAccount(db, { username: "sam", email: "sam@x.test", passwordHash: "h" });
    const id = staff("dana");
    addStaff(db, { institutionId: a, accountId: id, role: "advisor" });
    expect(deleteAccountAndData(db, id)).toBeNull();
    expect(db.select().from(accounts).where(eq(accounts.id, id)).get()).toBeUndefined();
    expect(staffRow(db, id)).toBeNull();
    expect(db.select().from(students).all()).toHaveLength(made.ok ? 1 : 0);
  });
});
