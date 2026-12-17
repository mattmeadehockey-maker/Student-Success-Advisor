/**
 * Accounts and sessions in the database. No cookies or Next imports here, so tests can run it on an
 * in-memory database; src/lib/auth/session.ts adds the cookie on top.
 */

import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import type { Conn } from "@/shared/semesters/semesters";
import { accountProfiles, accounts, invites, sessions, students } from "@/shared/db/schema";
import { consumeInvite, inviteIsValid, inviteInstitutionId, markInviteUsedBy } from "./invites";
import { capacityOf } from "@/shared/institution/capacity";
import type { SignupPolicy } from "./signup-policy";

export type CreateAccountResult =
  | { ok: true; accountId: string; studentId: string; claimedExisting: boolean }
  | { ok: false; field: "username" | "email" | "invite" | "form"; message: string };

/** Who may sign up, checked inside the same transaction that creates the account. Left out, anyone may (tests, scripts). */
export interface SignupAccess {
  policy: SignupPolicy;
  inviteCode?: string;
  now?: Date;
}

/**
 * Makes an account with its student. The very first account takes over the student that was already
 * in the database (the data imported before accounts existed), so nothing is lost; later accounts
 * start with an empty student of their own. With `access`, a later account also needs the policy to allow it:
 * "closed" refuses, "invite" spends a valid one-time code (only if everything else checks out).
 */
export function createAccount(
  db: Db,
  input: {
    username: string;
    email: string;
    passwordHash: string;
    firstName?: string;
    lastName?: string;
    /** The campus channel code from the link they arrived through (already checked with parseRef). */
    signupRef?: string | null;
  },
  access?: SignupAccess,
): CreateAccountResult {
  const username = input.username.trim();
  const email = input.email.trim();
  try {
    return db.transaction((tx) => {
      // The gate comes first, so someone without an invite learns nothing about which names are taken.
      const anyAccount = tx.select({ id: accounts.id }).from(accounts).limit(1).get();
      const now = access?.now ?? new Date();
      if (anyAccount && access?.policy === "closed")
        return { ok: false, field: "form", message: "Sign-ups are closed." } as const;
      if (anyAccount && access?.policy === "invite" && !inviteIsValid(tx, access.inviteCode ?? "", now))
        return {
          ok: false,
          field: "invite",
          message: "That invite code isn't valid. It may be mistyped, already used or expired.",
        } as const;

      const nameTaken = tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(sql`lower(${accounts.username}) = lower(${username})`)
        .get();
      if (nameTaken)
        return {
          ok: false,
          field: "username",
          message: "That username is taken.",
        } as const;
      const emailTaken = tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(sql`lower(${accounts.email}) = lower(${email})`)
        .get();
      if (emailTaken)
        return {
          ok: false,
          field: "email",
          message: "An account with that email already exists.",
        } as const;

      // Spend the code only now that nothing else can fail; if the insert below throws, this rolls back too.
      // An invite link still counts when sign-up is open (it was already checked above when the policy is "invite");
      // an old or mistyped one is simply ignored there.
      const inviteId =
        anyAccount && (access?.policy === "invite" || (access?.policy === "open" && access.inviteCode))
          ? consumeInvite(tx, access.inviteCode ?? "", now)
          : null;
      // A school's code stops working once its seats are full (checked in the same transaction as the insert).
      const codeInstitution = inviteId ? inviteInstitutionId(tx, inviteId) : null;
      if (inviteId && codeInstitution && capacityOf(tx, codeInstitution).full) {
        tx.update(invites).set({ usedAt: null }).where(eq(invites.id, inviteId)).run(); // hand the code back
        return {
          ok: false,
          field: "invite",
          message: "This school has no seats left. Ask your advising office.",
        } as const;
      }
      const existing = anyAccount
        ? undefined
        : tx.select().from(students).orderBy(asc(students.createdAt)).limit(1).get();
      const firstName = input.firstName?.trim() || null;
      const lastName = input.lastName?.trim() || null;
      const fullName = [firstName, lastName].filter(Boolean).join(" ");
      let studentId: string;
      if (existing) {
        studentId = existing.id;
        if (firstName && lastName)
          tx.update(students).set({ firstName, lastName, name: fullName }).where(eq(students.id, existing.id)).run();
      } else {
        studentId = tx
          .insert(students)
          .values({
            name: fullName || username,
            firstName,
            lastName,
            institutionId: codeInstitution,
          })
          .returning({ id: students.id })
          .get().id;
      }

      const accountId = tx
        .insert(accounts)
        .values({
          studentId,
          username,
          email,
          passwordHash: input.passwordHash,
          signupRef: input.signupRef ?? null,
          // The person setting the app up runs it: no email to confirm (mail may not be set up yet), and admin rights.
          ...(anyAccount ? {} : { emailVerifiedAt: now, isOwner: true }),
        })
        .returning({ id: accounts.id })
        .get().id;
      if (inviteId) {
        markInviteUsedBy(tx, inviteId, accountId);
        // "How did you hear about this": the new student arrived through an invite. The About you card still shows.
        tx.insert(accountProfiles).values({ studentId, heardFrom: "invite" }).run();
      }
      return {
        ok: true,
        accountId,
        studentId,
        claimedExisting: existing !== undefined,
      } as const;
    });
  } catch {
    // Two sign-ups racing for the same name hit the unique index.
    return {
      ok: false,
      field: "username",
      message: "That username or email is already in use.",
    };
  }
}

export function countAccounts(db: Db): number {
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(accounts)
      .get()?.n ?? 0
  );
}

export function findAccountByUsername(db: Db, username: string) {
  return (
    db
      .select()
      .from(accounts)
      .where(sql`lower(${accounts.username}) = lower(${username.trim()})`)
      .get() ?? null
  );
}

export function findAccountByEmail(db: Db, email: string) {
  return (
    db
      .select()
      .from(accounts)
      .where(sql`lower(${accounts.email}) = lower(${email.trim()})`)
      .get() ?? null
  );
}

/** Sign-in takes an email or a username: anything with an @ is looked up as an email. */
export function findAccountByLogin(db: Db, login: string) {
  return login.includes("@") ? findAccountByEmail(db, login) : findAccountByUsername(db, login);
}

/** `base`, or `base2`, `base3`… : the first username nobody has (ignoring case). */
export function freeUsername(db: Db, base: string): string {
  for (let n = 1; n < 1000; n++) {
    const name = n === 1 ? base : `${base}${n}`;
    if (!findAccountByUsername(db, name)) return name;
  }
  return `${base}${Date.now().toString(36)}`;
}

// ---------------------------------------------------------------------------
// Sessions. The cookie holds a random token; only its hash is stored.

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function createSession(db: Db, accountId: string): string {
  const token = randomBytes(32).toString("base64url");
  db.insert(sessions)
    .values({ id: hashToken(token), accountId })
    .run();
  return token;
}

/** Sessions don't expire; a day is how stale "last used" may get before it's refreshed. */
const TOUCH_AFTER_MS = 24 * 3_600_000;

export interface SessionInfo {
  accountId: string;
  /** 'student' accounts have a student record; 'staff' accounts (advisors, administrators) never do. */
  role: "student" | "staff";
  /** The student record, or null for staff. */
  studentId: string | null;
  username: string;
  /** False until the address is confirmed; the app sends such a browser to /verify-email. */
  emailVerified: boolean;
  isOwner: boolean;
}

/** The session's account, or null. A disabled account's sessions are ended here, so disabling takes effect at once. */
export function findSession(db: Db, token: string, now: Date): SessionInfo | null {
  const id = hashToken(token);
  const row = db
    .select({
      accountId: accounts.id,
      role: accounts.role,
      studentId: accounts.studentId,
      username: accounts.username,
      emailVerifiedAt: accounts.emailVerifiedAt,
      isOwner: accounts.isOwner,
      disabledAt: accounts.disabledAt,
      lastUsedAt: sessions.lastUsedAt,
    })
    .from(sessions)
    .innerJoin(accounts, eq(accounts.id, sessions.accountId))
    .where(eq(sessions.id, id))
    .get();
  if (!row) return null;
  if (row.disabledAt) {
    deleteSessionsFor(db, row.accountId);
    return null;
  }
  if (now.getTime() - row.lastUsedAt.getTime() > TOUCH_AFTER_MS)
    db.update(sessions).set({ lastUsedAt: now }).where(eq(sessions.id, id)).run();
  return {
    accountId: row.accountId,
    role: row.role,
    studentId: row.studentId,
    username: row.username,
    emailVerified: row.emailVerifiedAt !== null,
    isOwner: row.isOwner,
  };
}

export function deleteSession(db: Db, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.id, hashToken(token)))
    .run();
}

// ---------------------------------------------------------------------------
// Recovery and deletion.

export function findAccountById(db: Db, accountId: string) {
  return db.select().from(accounts).where(eq(accounts.id, accountId)).get() ?? null;
}

/** Signs an account out of every browser, or every one except the one whose cookie token is given. */
export function deleteSessionsFor(db: Conn, accountId: string, exceptToken?: string | null): void {
  const keep = exceptToken ? hashToken(exceptToken) : null;
  db.delete(sessions)
    .where(keep ? and(eq(sessions.accountId, accountId), ne(sessions.id, keep)) : eq(sessions.accountId, accountId))
    .run();
}

/**
 * Stores a new password hash. Every other browser is signed out (a changed or reset password should end
 * sessions someone else may be holding); `exceptToken` keeps the current one.
 */
export function setPassword(
  db: Db,
  accountId: string,
  passwordHash: string,
  opts: { mustChange?: boolean; exceptToken?: string | null } = {},
): void {
  db.transaction((tx) => {
    tx.update(accounts)
      .set({ passwordHash, mustChangePassword: opts.mustChange ?? false })
      .where(eq(accounts.id, accountId))
      .run();
    deleteSessionsFor(tx, accountId, opts.exceptToken);
  });
}

/**
 * Deletes the account and everything under its student (courses, grades, syllabi, Canvas data, saved
 * keys, sessions). Returns the student id so the caller can remove the uploaded PDFs, which are on disk.
 */
export function deleteAccountAndData(db: Db, accountId: string): string | null {
  return db.transaction((tx) => {
    const account = tx.select({ studentId: accounts.studentId }).from(accounts).where(eq(accounts.id, accountId)).get();
    if (!account) return null;
    if (!account.studentId) {
      tx.delete(accounts).where(eq(accounts.id, accountId)).run(); // staff: no student data; sessions and staff row cascade
      return null;
    }
    tx.delete(students).where(eq(students.id, account.studentId)).run(); // everything else cascades
    return account.studentId;
  });
}

/** How long a sign-up may sit unconfirmed before it is removed (freeing its username and email). */
export const UNVERIFIED_GRACE_MS = 7 * 86_400_000;

/**
 * Removes accounts whose email was never confirmed within the grace period, with their (empty) data, so a typo
 * or someone signing up with another person's address doesn't hold that name or address forever. Returns the
 * student ids removed, for their upload folders.
 */
export function deleteStaleUnverified(db: Db, now: Date = new Date()): string[] {
  return db.transaction((tx) => {
    const stale = tx
      .select({ studentId: accounts.studentId })
      .from(accounts)
      .where(
        and(
          isNull(accounts.emailVerifiedAt),
          isNotNull(accounts.studentId),
          eq(accounts.isOwner, false),
          lt(accounts.createdAt, new Date(now.getTime() - UNVERIFIED_GRACE_MS)),
        ),
      )
      .all()
      .flatMap((r) => (r.studentId ? [r.studentId] : []));
    if (stale.length > 0) tx.delete(students).where(inArray(students.id, stale)).run();
    return stale;
  });
}

/**
 * Makes a staff account (an advisor or administrator): no student record, an email and password, and a row in
 * `institution_staff` (src/shared/institution/staff.ts adds that). The email is confirmed already when `verified` is set,
 * as for an account an owner makes by hand.
 */
export function createStaffAccount(
  db: Db,
  input: { username: string; email: string; passwordHash: string; mustChangePassword?: boolean; verified?: boolean },
  now: Date = new Date(),
): { ok: true; accountId: string } | { ok: false; field: "username" | "email"; message: string } {
  const username = input.username.trim();
  const email = input.email.trim();
  if (findAccountByUsername(db, username)) return { ok: false, field: "username", message: "That username is taken." };
  if (findAccountByEmail(db, email))
    return { ok: false, field: "email", message: "An account with that email already exists." };
  const accountId = db
    .insert(accounts)
    .values({
      role: "staff",
      studentId: null,
      username,
      email,
      passwordHash: input.passwordHash,
      mustChangePassword: input.mustChangePassword ?? false,
      emailVerifiedAt: input.verified ? now : null,
    })
    .returning({ id: accounts.id })
    .get().id;
  return { ok: true, accountId };
}

/** Saves a student's first and last name (already validated) and keeps `name` as "First Last". */
export function setStudentName(db: Db, studentId: string, firstName: string, lastName: string): void {
  db.update(students)
    .set({ firstName, lastName, name: `${firstName} ${lastName}` })
    .where(eq(students.id, studentId))
    .run();
}
