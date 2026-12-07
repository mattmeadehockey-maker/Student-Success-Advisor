import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { createAccount, createSession, deleteSession, findAccountByUsername, findSession, hashToken } from "./accounts";
import { hashPassword, verifyPassword } from "./password";
import { lockedFor, MAX_FAILURES, recordFailure, recordSuccess, resetThrottle } from "./throttle";
import { validateName, validateSignUp } from "./validate";

const good = {
  firstName: "Matt",
  lastName: "Meade",
  username: "matt_m",
  email: "matt@example.com",
  password: "correct horse",
  confirm: "correct horse",
};

describe("passwords", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashPassword("correct horse");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse", hash)).toBe(true);
    expect(await verifyPassword("Correct horse", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("rejects a malformed stored hash instead of throwing", async () => {
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
    expect(await verifyPassword("x", "scrypt$16384$8$1$$")).toBe(false);
  });
});

describe("validateSignUp", () => {
  it("accepts a good sign-up and trims the name and email", () => {
    const r = validateSignUp({
      ...good,
      username: " matt_m ",
      email: " matt@example.com ",
    });
    expect(r).toEqual({
      ok: true,
      value: {
        firstName: "Matt",
        lastName: "Meade",
        username: "matt_m",
        email: "matt@example.com",
        password: "correct horse",
      },
    });
  });

  it("reports each field", () => {
    const r = validateSignUp({
      firstName: "",
      lastName: " ",
      username: "a",
      email: "nope",
      password: "short",
      confirm: "other",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["email", "firstName", "lastName", "password", "username"]);
  });

  it("rejects odd characters in a username", () => {
    const r = validateSignUp({ ...good, username: "matt m!" });
    expect(!r.ok && r.errors.username).toBeTruthy();
  });

  it("needs the two passwords to match", () => {
    const r = validateSignUp({ ...good, confirm: "different one" });
    expect(!r.ok && r.errors.confirm).toBeTruthy();
  });

  it("refuses a password equal to the username", () => {
    const r = validateSignUp({
      ...good,
      username: "password1",
      password: "Password1",
      confirm: "Password1",
    });
    expect(!r.ok && r.errors.password).toBeTruthy();
  });
});

describe("accounts and sessions", () => {
  let db: ReturnType<typeof openDb>;
  beforeEach(() => {
    db = openDb(":memory:");
  });

  it("the first account takes over the student that was already there", () => {
    const existing = db.insert(students).values({ name: "Imported" }).returning({ id: students.id }).get();
    const r = createAccount(db, {
      username: "matt",
      email: "m@example.com",
      passwordHash: "h",
    });
    expect(r).toMatchObject({
      ok: true,
      studentId: existing.id,
      claimedExisting: true,
    });
  });

  it("later accounts get a student of their own", () => {
    const first = createAccount(db, {
      username: "matt",
      email: "m@example.com",
      passwordHash: "h",
    });
    const second = createAccount(db, {
      username: "sam",
      email: "s@example.com",
      passwordHash: "h",
    });
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      expect(second.studentId).not.toBe(first.studentId);
      expect(second.claimedExisting).toBe(false);
    }
    expect(db.select().from(students).all()).toHaveLength(2);
  });

  it("refuses a taken username or email, ignoring case", () => {
    createAccount(db, {
      username: "Matt",
      email: "M@Example.com",
      passwordHash: "h",
    });
    expect(
      createAccount(db, {
        username: "matt",
        email: "other@example.com",
        passwordHash: "h",
      }),
    ).toMatchObject({
      ok: false,
      field: "username",
    });
    expect(
      createAccount(db, {
        username: "other",
        email: "m@example.com",
        passwordHash: "h",
      }),
    ).toMatchObject({
      ok: false,
      field: "email",
    });
  });

  it("finds an account by username in any case", () => {
    createAccount(db, {
      username: "Matt",
      email: "m@example.com",
      passwordHash: "h",
    });
    expect(findAccountByUsername(db, "mATT")?.username).toBe("Matt");
    expect(findAccountByUsername(db, "nobody")).toBeNull();
  });

  it("signs in with a token and stores only its hash", () => {
    const r = createAccount(db, {
      username: "matt",
      email: "m@example.com",
      passwordHash: "h",
    });
    if (!r.ok) throw new Error("setup");
    const token = createSession(db, r.accountId);
    expect(findSession(db, token, new Date())).toMatchObject({
      accountId: r.accountId,
      studentId: r.studentId,
      username: "matt",
    });
    expect(findSession(db, "a-different-token", new Date())).toBeNull();
    const stored = db.$client.prepare("select id from sessions").all() as {
      id: string;
    }[];
    expect(stored.map((s) => s.id)).toEqual([hashToken(token)]);
    expect(stored[0].id).not.toBe(token);
  });

  it("signing out removes the session, and a session never expires on its own", () => {
    const r = createAccount(db, {
      username: "matt",
      email: "m@example.com",
      passwordHash: "h",
    });
    if (!r.ok) throw new Error("setup");
    const token = createSession(db, r.accountId);
    const tenYears = new Date(Date.now() + 10 * 365 * 24 * 3_600_000);
    expect(findSession(db, token, tenYears)).not.toBeNull();
    deleteSession(db, token);
    expect(findSession(db, token, new Date())).toBeNull();
  });
});

describe("sign-in throttle", () => {
  beforeEach(resetThrottle);

  it("locks a username after repeated failures, then lets it back in", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < MAX_FAILURES; i++) recordFailure("Matt", t0 + i);
    expect(lockedFor("matt", t0 + 10)).toBeGreaterThan(0);
    expect(lockedFor("matt", t0 + 16 * 60_000)).toBe(0);
  });

  it("does not lock before the limit, and a success clears the count", () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordFailure("matt");
    expect(lockedFor("matt")).toBe(0);
    recordSuccess("matt");
    recordFailure("matt");
    expect(lockedFor("matt")).toBe(0);
  });
});

describe("validateName", () => {
  it("trims and collapses spaces", () => {
    expect(validateName("  Mary   Ann ", " O'Neil ")).toEqual({
      ok: true,
      value: { firstName: "Mary Ann", lastName: "O'Neil" },
    });
  });
  it("requires both and caps the length", () => {
    const r = validateName("", "x".repeat(41));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["firstName", "lastName"]);
  });
});
