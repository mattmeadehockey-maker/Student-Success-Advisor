import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, courses, semesters, sessions, students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import {
  createAccount,
  createSession,
  deleteAccountAndData,
  deleteSessionsFor,
  findAccountByUsername,
  findSession,
  setPassword,
} from "./accounts";
import { hashPassword, verifyPassword } from "./password";
import { resetPassword } from "./reset";
import { checkNewPassword } from "./validate";

let db: Db;
let a: { accountId: string; studentId: string };
let b: { accountId: string; studentId: string };

async function signUp(name: string) {
  const r = createAccount(db, {
    username: name,
    email: `${name}@example.com`,
    passwordHash: await hashPassword("old-password"),
  });
  if (!r.ok) throw new Error("sign-up failed");
  return { accountId: r.accountId, studentId: r.studentId };
}

beforeEach(async () => {
  db = openDb(":memory:");
  a = await signUp("alice");
  b = await signUp("bobby");
});

describe("setPassword", () => {
  it("replaces the hash, clears the must-change flag and signs out the other browsers", async () => {
    const keep = createSession(db, a.accountId);
    const other = createSession(db, a.accountId);
    const bobs = createSession(db, b.accountId);
    setPassword(db, a.accountId, await hashPassword("new-password"), { exceptToken: keep });

    const row = findAccountByUsername(db, "alice")!;
    expect(await verifyPassword("new-password", row.passwordHash)).toBe(true);
    expect(await verifyPassword("old-password", row.passwordHash)).toBe(false);
    expect(row.mustChangePassword).toBe(false);
    const now = new Date();
    expect(findSession(db, keep, now)).not.toBeNull();
    expect(findSession(db, other, now)).toBeNull();
    expect(findSession(db, bobs, now)).not.toBeNull(); // someone else's session is untouched
  });
});

describe("deleteSessionsFor", () => {
  it("signs one account out everywhere and leaves others alone", () => {
    createSession(db, a.accountId);
    createSession(db, a.accountId);
    const bobs = createSession(db, b.accountId);
    deleteSessionsFor(db, a.accountId);
    expect(db.select().from(sessions).where(eq(sessions.accountId, a.accountId)).all()).toHaveLength(0);
    expect(findSession(db, bobs, new Date())).not.toBeNull();
  });
});

describe("resetPassword (the admin command)", () => {
  it("gives a one-time password, flags the account and signs it out everywhere", async () => {
    const token = createSession(db, a.accountId);
    const r = await resetPassword(db, "ALICE");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.password).toHaveLength(16);
    const row = findAccountByUsername(db, "alice")!;
    expect(await verifyPassword(r.password, row.passwordHash)).toBe(true);
    expect(await verifyPassword("old-password", row.passwordHash)).toBe(false);
    expect(row.mustChangePassword).toBe(true);
    expect(findSession(db, token, new Date())).toBeNull();
  });

  it("changes nothing for an unknown username, and never touches another account", async () => {
    const before = JSON.stringify(db.select().from(accounts).all());
    expect(await resetPassword(db, "nobody")).toEqual({ ok: false });
    expect(JSON.stringify(db.select().from(accounts).all())).toBe(before);
    await resetPassword(db, "alice");
    const bob = findAccountByUsername(db, "bobby")!;
    expect(await verifyPassword("old-password", bob.passwordHash)).toBe(true);
    expect(bob.mustChangePassword).toBe(false);
  });

  it("makes a different password each time", async () => {
    const one = await resetPassword(db, "alice");
    const two = await resetPassword(db, "alice");
    expect(one.ok && two.ok && one.password !== two.password).toBe(true);
  });
});

describe("deleteAccountAndData", () => {
  it("removes the account, its student and everything under it, and nobody else's", () => {
    const sem = db.insert(semesters).values({ studentId: a.studentId, name: "Fall" }).returning().get();
    db.insert(courses)
      .values({
        studentId: a.studentId,
        semesterId: sem.id,
        name: "X",
        code: "X 1",
        term: "Fall",
        termStartDate: "2026-08-24",
      })
      .run();
    db.insert(courses)
      .values({ studentId: b.studentId, name: "Y", code: "Y 1", term: "Fall", termStartDate: "2026-08-24" })
      .run();
    const token = createSession(db, a.accountId);

    expect(deleteAccountAndData(db, a.accountId)).toBe(a.studentId);

    expect(findAccountByUsername(db, "alice")).toBeNull();
    expect(db.select().from(students).where(eq(students.id, a.studentId)).get()).toBeUndefined();
    expect(db.select().from(courses).where(eq(courses.studentId, a.studentId)).all()).toHaveLength(0);
    expect(db.select().from(semesters).where(eq(semesters.studentId, a.studentId)).all()).toHaveLength(0);
    expect(findSession(db, token, new Date())).toBeNull();
    expect(findAccountByUsername(db, "bobby")).not.toBeNull();
    expect(db.select().from(courses).where(eq(courses.studentId, b.studentId)).all()).toHaveLength(1);
  });

  it("does nothing for an unknown account", () => {
    expect(deleteAccountAndData(db, "nope")).toBeNull();
    expect(db.select().from(students).all()).toHaveLength(2);
  });
});

describe("checkNewPassword", () => {
  it("applies the sign-up rules", () => {
    expect(checkNewPassword("long-enough", "long-enough", "alice")).toBeNull();
    expect(checkNewPassword("short", "short", "alice")).toMatch(/at least 8/);
    expect(checkNewPassword("x".repeat(129), "x".repeat(129), "alice")).toMatch(/at most/);
    expect(checkNewPassword("Alice1234", "Alice1234", "alice1234")).toMatch(/username/);
    expect(checkNewPassword("long-enough", "different!", "alice")).toMatch(/match/);
  });
});
