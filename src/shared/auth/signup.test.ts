import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, invites, students } from "@/shared/db/schema";

// --- the actions, run against an in-memory database with the Next pieces stubbed ---------------------------
const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  forwardedFor: null as string | null,
  /** The campus ref cookie the visitor arrived with, and whether the action cleared it. */
  refCookie: undefined as string | undefined,
  refCleared: false,
  started: [] as string[],
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(h.forwardedFor ? { "x-forwarded-for": h.forwardedFor } : {}),
  cookies: async () => ({
    get: (name: string) => (name === "ssa_ref" && h.refCookie ? { name, value: h.refCookie } : undefined),
    delete: (name: string) => {
      if (name === "ssa_ref") h.refCleared = true;
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("./session", () => ({
  startSession: async (id: string) => void h.started.push(id),
  endSession: async () => {},
}));

import { signIn, signUp } from "./actions";
import { setTransportForTests } from "@/shared/email/send";
import { addressFrom } from "./client-ip";
import { consumeInvite, createInvite, inviteIsValid, listInvites, normalizeCode, revokeInvite } from "./invites";
import { createAccount, countAccounts, setStudentName } from "./accounts";
import { hashPassword } from "./password";
import { limitedFor, recordHit, resetRateLimits, SIGN_IN_FAILURES, SIGN_UPS } from "./rate-limit";
import { signupMode, signupPolicy } from "./signup-policy";
import { resetThrottle } from "./throttle";

const NOW = new Date("2026-12-03T12:00:00Z");
const DAY = 86_400_000;

async function addAccount(name: string, access?: Parameters<typeof createAccount>[2]) {
  return createAccount(
    h.db,
    { username: name, email: `${name}@example.com`, passwordHash: await hashPassword("password-1") },
    access,
  );
}

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const signUpForm = (name: string, invite = "") =>
  form({
    firstName: "Test",
    lastName: "Person",
    username: name,
    email: `${name}@example.com`,
    password: "password-1",
    confirm: "password-1",
    invite,
  });

beforeEach(() => {
  h.db = openDb(":memory:");
  h.forwardedFor = null;
  h.refCookie = undefined;
  h.refCleared = false;
  h.started = [];
  resetRateLimits();
  resetThrottle();
  delete process.env.ALLOW_SIGNUPS;
  delete process.env.TRUST_PROXY;
  setTransportForTests(async () => ({ ok: true }));
});

describe("sign-up policy", () => {
  it("reads ALLOW_SIGNUPS, defaulting to invite-only", () => {
    expect(signupPolicy(undefined)).toBe("invite");
    expect(signupPolicy("")).toBe("invite");
    expect(signupPolicy("maybe")).toBe("invite");
    for (const v of ["false", "FALSE", " 0 ", "no", "closed"]) expect(signupPolicy(v)).toBe("closed");
    for (const v of ["true", "True", "1", "yes", "open"]) expect(signupPolicy(v)).toBe("open");
  });

  it("lets the very first account in whatever the setting says", () => {
    for (const p of ["open", "invite", "closed"] as const) {
      expect(signupMode(p, 0)).toBe("first");
      expect(signupMode(p, 1)).toBe(p);
    }
  });
});

describe("invites", () => {
  it("makes a readable 16-character code and stores only its hash", () => {
    const { code } = createInvite(h.db, { label: "Sam", now: NOW });
    expect(code).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    expect(code).not.toMatch(/[01OIL]/);
    const [row] = h.db.select().from(invites).all();
    expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(normalizeCode(code));
  });

  it("makes different codes each time", () => {
    const codes = new Set(Array.from({ length: 50 }, () => createInvite(h.db, { label: "x" }).code));
    expect(codes.size).toBe(50);
  });

  it("works once, however it is typed", () => {
    const { code } = createInvite(h.db, { label: "Sam", now: NOW });
    const typed = ` ${code.toLowerCase().replaceAll("-", " ")} `;
    expect(inviteIsValid(h.db, typed, NOW)).toBe(true);
    expect(inviteIsValid(h.db, typed, NOW)).toBe(true); // checking doesn't spend it
    expect(consumeInvite(h.db, typed, NOW)).not.toBeNull();
    expect(consumeInvite(h.db, code, NOW)).toBeNull();
    expect(inviteIsValid(h.db, code, NOW)).toBe(false);
  });

  it("refuses unknown, short, empty and expired codes", () => {
    const { code } = createInvite(h.db, { label: "Sam", days: 2, now: NOW });
    expect(consumeInvite(h.db, "AAAA-BBBB-CCCC-DDDD", NOW)).toBeNull();
    expect(consumeInvite(h.db, code.slice(0, 9), NOW)).toBeNull();
    expect(consumeInvite(h.db, "", NOW)).toBeNull();
    expect(consumeInvite(h.db, code, new Date(NOW.getTime() + 2 * DAY + 1))).toBeNull();
    expect(consumeInvite(h.db, code, new Date(NOW.getTime() + 2 * DAY - 1000))).not.toBeNull();
  });

  it("lists status and can revoke only an unused invite", async () => {
    const a = createInvite(h.db, { label: "Ann", now: NOW });
    createInvite(h.db, { label: "Old", days: 1, now: new Date(NOW.getTime() - 5 * DAY) });
    const bob = createInvite(h.db, { label: "Bob", now: NOW });
    await addAccount("first");
    expect((await addAccount("bobby", { policy: "invite", inviteCode: bob.code, now: NOW })).ok).toBe(true);

    const byLabel = Object.fromEntries(listInvites(h.db, NOW).map((r) => [r.label, r]));
    expect(byLabel.Ann.status).toBe("unused");
    expect(byLabel.Old.status).toBe("expired");
    expect(byLabel.Bob.status).toBe("used");
    expect(byLabel.Bob.usedBy).toBe("bobby");

    expect(revokeInvite(h.db, byLabel.Bob.id)).toBe(0); // used: kept as a record
    expect(revokeInvite(h.db, "ab")).toBe(0); // too short to be a safe prefix
    expect(revokeInvite(h.db, byLabel.Ann.id.slice(0, 8))).toBe(1);
    expect(consumeInvite(h.db, a.code, NOW)).toBeNull();
  });
});

describe("createAccount with a sign-up policy", () => {
  it("lets the first account in with no code, even when closed", async () => {
    expect((await addAccount("owner", { policy: "closed" })).ok).toBe(true);
  });

  it("refuses every later account when closed, even with a valid invite", async () => {
    await addAccount("owner");
    const { code } = createInvite(h.db, { label: "Sam" });
    const r = await addAccount("sam", { policy: "closed", inviteCode: code });
    expect(r).toMatchObject({ ok: false, field: "form" });
    expect(countAccounts(h.db)).toBe(1);
    expect(inviteIsValid(h.db, code, new Date())).toBe(true); // not spent
  });

  it("needs a valid invite when invite-only, and spends it", async () => {
    await addAccount("owner");
    expect(await addAccount("sam", { policy: "invite" })).toMatchObject({ ok: false, field: "invite" });
    expect(await addAccount("sam", { policy: "invite", inviteCode: "AAAA-BBBB-CCCC-DDDD" })).toMatchObject({
      ok: false,
      field: "invite",
    });
    expect(countAccounts(h.db)).toBe(1);

    const { code } = createInvite(h.db, { label: "Sam" });
    expect((await addAccount("sam", { policy: "invite", inviteCode: code })).ok).toBe(true);
    expect(await addAccount("pat", { policy: "invite", inviteCode: code })).toMatchObject({
      ok: false,
      field: "invite",
    });
    expect(countAccounts(h.db)).toBe(2);
  });

  it("doesn't spend the code when the username is taken, and doesn't say which names exist without one", async () => {
    await addAccount("owner");
    const { code } = createInvite(h.db, { label: "Sam" });
    expect(await addAccount("owner", { policy: "invite", inviteCode: code })).toMatchObject({
      ok: false,
      field: "username",
    });
    expect(inviteIsValid(h.db, code, new Date())).toBe(true);
    // No code: the answer is about the code, never about the name.
    expect(await addAccount("owner", { policy: "invite", inviteCode: "" })).toMatchObject({
      ok: false,
      field: "invite",
    });
  });

  it("lets anyone in when open", async () => {
    await addAccount("owner");
    expect((await addAccount("sam", { policy: "open" })).ok).toBe(true);
  });
});

describe("per-address limits", () => {
  it("blocks after the maximum and frees the address when the window ends", () => {
    for (let i = 0; i < SIGN_UPS.max; i++) {
      expect(limitedFor(SIGN_UPS, "1.2.3.4", 1000)).toBe(0);
      recordHit(SIGN_UPS, "1.2.3.4", 1000);
    }
    expect(limitedFor(SIGN_UPS, "1.2.3.4", 2000)).toBe(SIGN_UPS.windowMs - 1000);
    expect(limitedFor(SIGN_UPS, "5.6.7.8", 2000)).toBe(0); // someone else is unaffected
    expect(limitedFor(SIGN_IN_FAILURES, "1.2.3.4", 2000)).toBe(0); // a different limit is unaffected
    expect(limitedFor(SIGN_UPS, "1.2.3.4", 1000 + SIGN_UPS.windowMs)).toBe(0);
  });
});

describe("addressFrom", () => {
  const hdrs = (o: Record<string, string>) => new Headers(o);
  it("ignores every header unless a proxy is trusted", () => {
    const h = hdrs({ "x-forwarded-for": "9.9.9.9", "fly-client-ip": "8.8.8.8" });
    for (const trust of [undefined, "", "false", "maybe"]) expect(addressFrom(h, trust)).toBe("unknown");
  });
  it("TRUST_PROXY=true takes the last X-Forwarded-For entry, the one the proxy added, never a client-claimed one", () => {
    expect(addressFrom(hdrs({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" }), "true")).toBe("1.2.3.4");
    expect(addressFrom(hdrs({ "x-forwarded-for": " 1.2.3.4 " }), "TRUE")).toBe("1.2.3.4");
    expect(addressFrom(hdrs({}), "true")).toBe("unknown");
  });
  it("TRUST_PROXY=fly takes Fly-Client-IP and ignores a forged X-Forwarded-For", () => {
    expect(addressFrom(hdrs({ "fly-client-ip": "1.2.3.4", "x-forwarded-for": "6.6.6.6" }), "fly")).toBe("1.2.3.4");
    expect(addressFrom(hdrs({ "x-forwarded-for": "6.6.6.6" }), "fly")).toBe("unknown");
  });
});

describe("the sign-up action", () => {
  it("creates the first account without a code and redirects", async () => {
    await expect(signUp(null, signUpForm("owner"))).rejects.toThrow(/^NEXT_REDIRECT \/$/);
    expect(countAccounts(h.db)).toBe(1);
    expect(h.started).toHaveLength(1);
  });

  it("saves the campus code the visitor arrived with, once, and ignores a bad one", async () => {
    h.refCookie = "finclub";
    await expect(signUp(null, signUpForm("owner"))).rejects.toThrow(/^NEXT_REDIRECT \/$/);
    expect(h.db.select().from(accounts).get()?.signupRef).toBe("finclub");
    expect(h.refCleared).toBe(true);

    h.refCookie = "<script>";
    const { code } = createInvite(h.db, { label: "Sam" });
    await expect(signUp(null, signUpForm("sam", code))).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.db.select().from(accounts).where(eq(accounts.username, "sam")).get()?.signupRef).toBeNull();
  });

  it("is invite-only by default after that", async () => {
    await addAccount("owner");
    expect(await signUp(null, signUpForm("sam"))).toMatchObject({ fields: { invite: expect.any(String) } });
    expect(countAccounts(h.db)).toBe(1);

    const { code } = createInvite(h.db, { label: "Sam" });
    await expect(signUp(null, signUpForm("sam", code))).rejects.toThrow(/^NEXT_REDIRECT \/verify-email$/);
    expect(countAccounts(h.db)).toBe(2);
    expect(await signUp(null, signUpForm("pat", code))).toMatchObject({ fields: { invite: expect.any(String) } });
  });

  it("ALLOW_SIGNUPS=false closes it, ALLOW_SIGNUPS=true opens it", async () => {
    await addAccount("owner");
    const { code } = createInvite(h.db, { label: "Sam" });
    process.env.ALLOW_SIGNUPS = "false";
    expect(await signUp(null, signUpForm("sam", code))).toMatchObject({ message: "Sign-ups are closed." });
    expect(countAccounts(h.db)).toBe(1);
    process.env.ALLOW_SIGNUPS = "true";
    await expect(signUp(null, signUpForm("sam"))).rejects.toThrow(/^NEXT_REDIRECT \/verify-email$/);
  });

  it("stops one address after too many attempts, but not another", async () => {
    await addAccount("owner");
    process.env.TRUST_PROXY = "true";
    h.forwardedFor = "1.1.1.1";
    for (let i = 0; i < SIGN_UPS.max; i++) await signUp(null, signUpForm("sam", "AAAA-BBBB-CCCC-DDDD"));
    const { code } = createInvite(h.db, { label: "Sam" });
    expect(await signUp(null, signUpForm("sam", code))).toMatchObject({
      message: expect.stringContaining("Too many tries"),
    });
    expect(countAccounts(h.db)).toBe(1);
    h.forwardedFor = "2.2.2.2";
    await expect(signUp(null, signUpForm("sam", code))).rejects.toThrow(/^NEXT_REDIRECT \/verify-email$/);
  });
});

// Each sign-in hashes a password on purpose slowly, so these loops take ~5 s alone and longer when the whole suite runs
// in parallel. The longer timeout only gives them time; the assertions are unchanged.
const SLOW = { timeout: 30_000 };

describe("the sign-in action", () => {
  it("locks an address after too many wrong passwords, even for usernames that were never tried", SLOW, async () => {
    await addAccount("owner");
    process.env.TRUST_PROXY = "true";
    h.forwardedFor = "1.1.1.1";
    for (let i = 0; i < SIGN_IN_FAILURES.max; i++)
      await signIn(null, form({ username: `guess${i}`, password: "nope-nope" }));
    // Even the right password is refused from that address now…
    expect(await signIn(null, form({ username: "owner", password: "password-1" }))).toMatchObject({
      message: expect.stringContaining("Too many tries"),
    });
    // …and fine from another.
    h.forwardedFor = "2.2.2.2";
    await expect(signIn(null, form({ username: "owner", password: "password-1" }))).rejects.toThrow(
      /^NEXT_REDIRECT \/$/,
    );
  });

  it("doesn't count successful sign-ins", SLOW, async () => {
    await addAccount("owner");
    for (let i = 0; i < SIGN_IN_FAILURES.max + 5; i++)
      await expect(signIn(null, form({ username: "owner", password: "password-1" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(h.db.select().from(accounts).where(eq(accounts.username, "owner")).all()).toHaveLength(1);
  });
});

describe("names at sign-up", () => {
  it("refuses a sign-up without an email (the name is asked for in the setup)", async () => {
    const fd = signUpForm("nameless");
    fd.set("email", "");
    const r = await signUp(null, fd);
    expect(r?.fields?.email).toBeTruthy();
    expect(countAccounts(h.db)).toBe(0);
  });

  it("stores first and last name, with name as First Last", async () => {
    await addAccount("owner");
    const created = createAccount(
      h.db,
      { username: "bea", email: "bea@example.com", passwordHash: "x", firstName: "Bea", lastName: "Lee" },
      { policy: "open" },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const row = h.db.select().from(students).where(eq(students.id, created.studentId)).get();
    expect(row).toMatchObject({ firstName: "Bea", lastName: "Lee", name: "Bea Lee" });
  });

  it("setStudentName changes only that student", async () => {
    const a = await addAccount("owner");
    const b = createAccount(h.db, { username: "bea", email: "bea@example.com", passwordHash: "x" }, { policy: "open" });
    if (!a.ok || !b.ok) throw new Error("setup");
    setStudentName(h.db, b.studentId, "Bea", "Lee");
    expect(h.db.select().from(students).where(eq(students.id, a.studentId)).get()?.lastName).toBeNull();
    expect(h.db.select().from(students).where(eq(students.id, b.studentId)).get()).toMatchObject({ name: "Bea Lee" });
  });
});

describe("email-only sign-up and email sign-in", () => {
  it("makes the username from the email, unique, and signs in with either", SLOW, async () => {
    await addAccount("owner");
    process.env.ALLOW_SIGNUPS = "open";
    const first = form({ email: "Alex.Rivera@babson.edu", password: "password-1" });
    await expect(signUp(null, first)).rejects.toThrow("NEXT_REDIRECT");
    const second = form({ email: "alex.rivera@other.edu", password: "password-1" });
    await expect(signUp(null, second)).rejects.toThrow("NEXT_REDIRECT");
    const names = h.db
      .select({ u: accounts.username })
      .from(accounts)
      .all()
      .map((r) => r.u);
    expect(names).toEqual(expect.arrayContaining(["alex.rivera", "alex.rivera2"]));

    await expect(signIn(null, form({ username: "ALEX.RIVERA@babson.edu", password: "password-1" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    await expect(signIn(null, form({ username: "alex.rivera2", password: "password-1" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(await signIn(null, form({ username: "alex.rivera@babson.edu", password: "wrong-pass" }))).toMatchObject({
      message: "Wrong email or password.",
    });
    delete process.env.ALLOW_SIGNUPS;
  });

  it("refuses a short password and a taken email", async () => {
    await addAccount("owner");
    process.env.ALLOW_SIGNUPS = "open";
    expect((await signUp(null, form({ email: "a@b.edu", password: "short" })))?.fields?.password).toBeTruthy();
    expect((await signUp(null, form({ email: "owner@example.com", password: "password-1" })))?.fields?.email).toBe(
      "An account with that email already exists.",
    );
    delete process.env.ALLOW_SIGNUPS;
  });
});

describe("usernameFromEmail", () => {
  it("keeps the allowed part of the address and pads short ones", async () => {
    const { usernameFromEmail } = await import("./validate");
    expect(usernameFromEmail("Alex.Rivera+x@babson.edu")).toBe("alex.riverax");
    expect(usernameFromEmail("jo@x.com")).toBe("jo0");
    expect(usernameFromEmail("..@x.com")).toBe("000");
    expect(usernameFromEmail(`${"a".repeat(60)}@x.com`).length).toBeLessThanOrEqual(28);
  });
});
