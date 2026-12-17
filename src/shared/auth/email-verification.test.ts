import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, emailTokens, sessions, students } from "@/shared/db/schema";

// --- the actions, run against an in-memory database with the Next pieces stubbed ---------------------------
const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  /** The account the fake cookie belongs to, or null when signed out. */
  current: null as string | null,
  started: [] as string[],
  sent: [] as { to: string; subject: string; text: string }[],
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, delete: () => {} }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@/features/courses/syllabus/uploads", () => ({ deleteStudentUploads: async () => {} }));
vi.mock("./session", async () => {
  const { findAccountById } = await import("./accounts");
  return {
    currentSession: async () => {
      const a = h.current ? findAccountById(h.db, h.current) : null;
      if (!a || a.disabledAt) return null;
      return {
        accountId: a.id,
        studentId: a.studentId,
        username: a.username,
        emailVerified: a.emailVerifiedAt !== null,
        isOwner: a.isOwner,
      };
    },
    currentSessionToken: async () => null,
    startSession: async (id: string) => {
      h.started.push(id);
      h.current = id;
    },
    endSession: async () => {
      h.current = null;
    },
  };
});

import { signIn, signUp } from "./actions";
import {
  createAccount,
  createSession,
  deleteStaleUnverified,
  findAccountByUsername,
  findSession,
  hashToken,
  UNVERIFIED_GRACE_MS,
} from "./accounts";
import {
  adminDeleteAccount,
  adminMarkVerified,
  adminSetAdmin,
  adminSetDisabled,
  adminSetSignupMode,
} from "./admin-actions";
import { listUsers, siteCounts } from "./admin-store";
import {
  changeSignupEmail,
  confirmEmail,
  requestPasswordReset,
  resendVerification,
  resetPasswordWithToken,
} from "./email-actions";
import {
  changeUnverifiedEmail,
  confirmEmailWithToken,
  createEmailToken,
  peekEmailToken,
  TOKEN_TTL_MS,
} from "./email-tokens";
import { hashPassword, verifyPassword } from "./password";
import { resetRateLimits } from "./rate-limit";
import { currentSignupPolicy, setSignupPolicy } from "./site-settings";
import { resetThrottle } from "./throttle";
import { getCurrentStudent } from "@/shared/data/courses";
import { emailConfig, appLink } from "@/shared/email/config";
import { sendEmail, setTransportForTests } from "@/shared/email/send";
import { verifyEmailMessage } from "@/shared/email/templates";

const NOW = new Date("2026-12-06T12:00:00Z");

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const signUpForm = (name: string) =>
  form({
    firstName: "Test",
    lastName: "Person",
    username: name,
    email: `${name}@example.com`,
    password: "password-1",
    confirm: "password-1",
  });

async function addAccount(name: string, verified = true) {
  const r = createAccount(h.db, {
    username: name,
    email: `${name}@example.com`,
    passwordHash: await hashPassword("password-1"),
  });
  if (!r.ok) throw new Error(r.message);
  // The very first account starts confirmed and admin; tests say what they need instead.
  h.db
    .update(accounts)
    .set(verified ? { emailVerifiedAt: NOW } : { emailVerifiedAt: null, isOwner: false })
    .where(eq(accounts.id, r.accountId))
    .run();
  return r.accountId;
}

/** The token in the newest email's link. */
function lastToken(): string {
  const m = /token=([A-Za-z0-9_-]+)/.exec(h.sent.at(-1)?.text ?? "");
  if (!m) throw new Error("no link in the last email");
  return m[1];
}

const redirectTo = (url: string) => new RegExp(`^NEXT_REDIRECT ${url.replace(/[?]/g, "\\?")}$`);

beforeEach(() => {
  h.db = openDb(":memory:");
  h.current = null;
  h.started = [];
  h.sent = [];
  resetRateLimits();
  resetThrottle();
  process.env.ALLOW_SIGNUPS = "open";
  setTransportForTests(async (msg) => {
    h.sent.push(msg);
    return { ok: true };
  });
});

describe("email links (tokens)", () => {
  it("are stored only as a hash, work once, and expire", async () => {
    const id = await addAccount("sam", false);
    const token = createEmailToken(h.db, { accountId: id, email: "sam@example.com", purpose: "verify", now: NOW });
    const row = h.db.select().from(emailTokens).get()!;
    expect(row.id).toBe(hashToken(token));
    expect(row.id).not.toContain(token);

    const late = new Date(NOW.getTime() + TOKEN_TTL_MS.verify + 1);
    expect(peekEmailToken(h.db, token, "verify", late)).toBeNull();
    expect(peekEmailToken(h.db, token, "reset", NOW)).toBeNull(); // wrong kind
    expect(confirmEmailWithToken(h.db, token, NOW)).toMatchObject({ accountId: id });
    expect(confirmEmailWithToken(h.db, token, NOW)).toBeNull(); // used
  });

  it("a newer link of the same kind cancels the older one", async () => {
    const id = await addAccount("sam");
    const first = createEmailToken(h.db, { accountId: id, email: "sam@example.com", purpose: "reset", now: NOW });
    const second = createEmailToken(h.db, { accountId: id, email: "sam@example.com", purpose: "reset", now: NOW });
    expect(peekEmailToken(h.db, first, "reset", NOW)).toBeNull();
    expect(peekEmailToken(h.db, second, "reset", NOW)).toMatchObject({ accountId: id });
  });

  it("a verify link stops working once the address changes", async () => {
    const id = await addAccount("sam", false);
    const token = createEmailToken(h.db, { accountId: id, email: "sam@example.com", purpose: "verify", now: NOW });
    expect(changeUnverifiedEmail(h.db, id, "sam2@example.com")).toEqual({ ok: true });
    expect(peekEmailToken(h.db, token, "verify", NOW)).toBeNull();
  });

  it("refuses garbage tokens without touching the database", () => {
    expect(peekEmailToken(h.db, "", "verify")).toBeNull();
    expect(peekEmailToken(h.db, "x".repeat(500), "verify")).toBeNull();
  });
});

describe("sign-up and the verification gate", () => {
  it("the first account starts confirmed and admin; later ones start unconfirmed", async () => {
    await expect(signUp(null, signUpForm("owner"))).rejects.toThrow(redirectTo("/"));
    await expect(signUp(null, signUpForm("sam"))).rejects.toThrow(redirectTo("/verify-email"));
    const owner = findAccountByUsername(h.db, "owner")!;
    const sam = findAccountByUsername(h.db, "sam")!;
    expect(owner.emailVerifiedAt).not.toBeNull();
    expect(owner.isOwner).toBe(true);
    expect(sam.emailVerifiedAt).toBeNull();
    expect(sam.isOwner).toBe(false);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0].to).toBe("sam@example.com");
  });

  it("an unconfirmed account is sent to /verify-email; the link confirms it and opens the app", async () => {
    await addAccount("owner");
    await expect(signUp(null, signUpForm("sam"))).rejects.toThrow(redirectTo("/verify-email"));
    await expect(getCurrentStudent()).rejects.toThrow(redirectTo("/verify-email"));
    await expect(confirmEmail(null, form({ token: lastToken() }))).rejects.toThrow(redirectTo("/"));
    await expect(getCurrentStudent()).resolves.toMatchObject({ firstName: null });
  });

  it("confirming on another device (not signed in) says to sign in", async () => {
    await addAccount("owner");
    await expect(signUp(null, signUpForm("sam"))).rejects.toThrow();
    h.current = null;
    expect(await confirmEmail(null, form({ token: lastToken() }))).toMatchObject({ ok: true });
    expect(findAccountByUsername(h.db, "sam")!.emailVerifiedAt).not.toBeNull();
  });

  it("sign-in of an unconfirmed account goes to /verify-email", async () => {
    await addAccount("sam", false);
    await expect(signIn(null, form({ username: "sam", password: "password-1" }))).rejects.toThrow(
      redirectTo("/verify-email"),
    );
  });

  it("resending is limited to once a minute", async () => {
    h.current = await addAccount("sam", false);
    expect(await resendVerification()).toMatchObject({ ok: true });
    expect(await resendVerification()).toMatchObject({ ok: false, message: expect.stringContaining("minute") });
    expect(h.sent).toHaveLength(1);
  });

  it("fixing a mistyped address sends a link to the new one, and refuses an address in use", async () => {
    await addAccount("pat");
    h.current = await addAccount("sam", false);
    expect(await changeSignupEmail(null, form({ email: "pat@example.com" }))).toMatchObject({ ok: false });
    expect(await changeSignupEmail(null, form({ email: "sam.new@example.com" }))).toMatchObject({ ok: true });
    expect(h.sent.at(-1)?.to).toBe("sam.new@example.com");
  });

  it("findSession reports confirmation, and ends a disabled account's sessions", async () => {
    const id = await addAccount("sam", false);
    const token = createSession(h.db, id);
    expect(findSession(h.db, token, NOW)).toMatchObject({ emailVerified: false, isOwner: false });
    h.db.update(accounts).set({ disabledAt: NOW }).where(eq(accounts.id, id)).run();
    expect(findSession(h.db, token, NOW)).toBeNull();
    expect(h.db.select().from(sessions).all()).toHaveLength(0);
  });

  it("a disabled account can't sign in", async () => {
    const id = await addAccount("sam");
    h.db.update(accounts).set({ disabledAt: NOW }).where(eq(accounts.id, id)).run();
    expect(await signIn(null, form({ username: "sam", password: "password-1" }))).toMatchObject({
      message: expect.stringContaining("turned off"),
    });
  });

  it("removes sign-ups left unconfirmed past the grace period, and nothing else", async () => {
    await addAccount("owner");
    const old = await addAccount("old", false);
    await addAccount("fresh", false);
    h.db
      .update(accounts)
      .set({ createdAt: new Date(NOW.getTime() - UNVERIFIED_GRACE_MS - 1) })
      .where(eq(accounts.id, old))
      .run();
    expect(deleteStaleUnverified(h.db, NOW)).toHaveLength(1);
    expect(
      listUsers(h.db)
        .map((u) => u.username)
        .sort(),
    ).toEqual(["fresh", "owner"]);
    expect(h.db.select().from(students).all()).toHaveLength(2);
  });
});

describe("forgot password", () => {
  it("answers the same for known and unknown addresses, and only emails the known one", async () => {
    await addAccount("sam");
    const known = await requestPasswordReset(null, form({ email: "SAM@example.com" }));
    const unknown = await requestPasswordReset(null, form({ email: "nobody@example.com" }));
    expect(known).toEqual(unknown);
    expect(h.sent.map((m) => m.to)).toEqual(["sam@example.com"]);
  });

  it("limits requests for one address", async () => {
    await addAccount("sam");
    for (let i = 0; i < 3; i++) await requestPasswordReset(null, form({ email: "sam@example.com" }));
    expect(await requestPasswordReset(null, form({ email: "sam@example.com" }))).toMatchObject({ ok: false });
    expect(h.sent).toHaveLength(3);
  });

  it("the link sets a new password, signs out other browsers, confirms the email, and works once", async () => {
    const id = await addAccount("sam", false);
    createSession(h.db, id);
    await requestPasswordReset(null, form({ email: "sam@example.com" }));
    const token = lastToken();
    expect(await resetPasswordWithToken(null, form({ token, password: "short", confirm: "short" }))).toMatchObject({
      ok: false,
    });
    await expect(
      resetPasswordWithToken(null, form({ token, password: "new-password-2", confirm: "new-password-2" })),
    ).rejects.toThrow(redirectTo("/"));
    const sam = findAccountByUsername(h.db, "sam")!;
    expect(await verifyPassword("new-password-2", sam.passwordHash)).toBe(true);
    expect(sam.emailVerifiedAt).not.toBeNull();
    expect(h.db.select().from(sessions).all()).toHaveLength(0); // the stub's new session isn't a row
    expect(
      await resetPasswordWithToken(null, form({ token, password: "other-pass-3", confirm: "other-pass-3" })),
    ).toMatchObject({ ok: false });
  });
});

describe("sign-up mode", () => {
  it("the Admin page's choice wins over ALLOW_SIGNUPS", () => {
    expect(currentSignupPolicy(h.db, "invite")).toBe("invite");
    setSignupPolicy(h.db, "closed");
    expect(currentSignupPolicy(h.db, "open")).toBe("closed");
    setSignupPolicy(h.db, "open");
    expect(currentSignupPolicy(h.db, "closed")).toBe("open");
  });
});

describe("admin actions", () => {
  it("are not found for anyone who isn't an admin", async () => {
    await addAccount("owner");
    const sam = await addAccount("sam");
    h.db.update(accounts).set({ isOwner: false }).where(eq(accounts.username, "owner")).run();
    h.current = sam;
    const fd = form({ accountId: sam, mode: "closed", confirmUsername: "sam" });
    for (const action of [adminSetSignupMode, adminMarkVerified, adminSetDisabled, adminSetAdmin, adminDeleteAccount])
      await expect(action(null, fd)).rejects.toThrow("NEXT_NOT_FOUND");
    h.current = null;
    await expect(adminSetSignupMode(null, fd)).rejects.toThrow(redirectTo("/login"));
  });

  it("can't turn off, demote or delete the admin's own account", async () => {
    const owner = await addAccount("owner");
    h.db.update(accounts).set({ isOwner: true }).where(eq(accounts.id, owner)).run();
    h.current = owner;
    for (const fd of [
      form({ accountId: owner, disable: "yes" }),
      form({ accountId: owner, admin: "no" }),
      form({ accountId: owner, confirmUsername: "owner" }),
    ]) {
      expect(await adminSetDisabled(null, fd)).toMatchObject({ ok: false });
      expect(await adminSetAdmin(null, fd)).toMatchObject({ ok: false });
      expect(await adminDeleteAccount(null, fd)).toMatchObject({ ok: false });
    }
    expect(findAccountByUsername(h.db, "owner")).toMatchObject({ isOwner: true, disabledAt: null });
  });

  it("turns an account off and on, and deletes only with the exact username", async () => {
    const owner = await addAccount("owner");
    h.current = owner;
    const sam = await addAccount("sam");
    createSession(h.db, sam);
    expect(await adminSetDisabled(null, form({ accountId: sam, disable: "yes" }))).toMatchObject({ ok: true });
    expect(h.db.select().from(sessions).where(eq(sessions.accountId, sam)).all()).toHaveLength(0);
    expect(await adminSetDisabled(null, form({ accountId: sam, disable: "no" }))).toMatchObject({ ok: true });
    expect(await adminDeleteAccount(null, form({ accountId: sam, confirmUsername: "Sam" }))).toMatchObject({
      ok: false,
    });
    expect(await adminDeleteAccount(null, form({ accountId: sam, confirmUsername: "sam" }))).toMatchObject({
      ok: true,
    });
    expect(siteCounts(h.db, NOW).accounts).toBe(1);
  });
});

describe("migration 0021", () => {
  it("marks existing accounts confirmed and makes the oldest one admin", async () => {
    const first = await addAccount("owner", false);
    await addAccount("sam", false);
    // Make it look like before the migration, then run its backfill.
    h.db.update(accounts).set({ emailVerifiedAt: null, isOwner: false }).run();
    // Migration 0021 wrote `is_admin`; the column is `is_owner` now (migration 0076 and the accounts rebuild).
    const sql = fs
      .readFileSync(path.resolve(__dirname, "../../../drizzle/0021_email_verification_admin.sql"), "utf8")
      .replaceAll("is_admin", "is_owner");
    const updates = sql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("UPDATE"));
    expect(updates).toHaveLength(2);
    const raw = (h.db as unknown as { $client: { exec(sql: string): void } }).$client;
    for (const u of updates) raw.exec(u);
    const rows = listUsers(h.db);
    expect(rows.every((r) => r.verified)).toBe(true);
    expect(rows.filter((r) => r.isOwner).map((r) => r.id)).toEqual([first]);
  });
});

describe("email sending", () => {
  it("builds links from APP_URL, never the request", () => {
    const cfg = emailConfig({ APP_URL: "https://ssadvisor.fly.dev/" });
    expect(appLink(cfg, "/verify", { token: "abc" })).toBe("https://ssadvisor.fly.dev/verify?token=abc");
  });

  it("in production without a key: sends nothing, logs no message body, and says so", async () => {
    setTransportForTests(null);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const msg = verifyEmailMessage("sam@example.com", "sam", "https://x.test/verify?token=SECRET-TOKEN");
    const result = await sendEmail(msg, { NODE_ENV: "production" });
    expect(result.ok).toBe(false);
    const logged = [...err.mock.calls, ...log.mock.calls].flat().join(" ");
    expect(logged).not.toContain("SECRET-TOKEN");
    expect(logged).toContain("RESEND_API_KEY");
    err.mockRestore();
    log.mockRestore();
  });

  it("escapes the username in the HTML", () => {
    const msg = verifyEmailMessage("a@b.co", "<script>", "https://x.test/verify?token=t");
    expect(msg.html).not.toContain("<script>");
    expect(msg.html).toContain("&lt;script&gt;");
  });
});
