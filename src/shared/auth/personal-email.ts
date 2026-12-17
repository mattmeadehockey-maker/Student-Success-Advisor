/**
 * A personal email on an account (restructure plan 7.11): so a student can still reach their data when the school deletes
 * their school account. Used only for getting back in and for export and closing notices. No Next imports.
 */

import { and, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";
import { consumeEmailToken, createEmailToken } from "./email-tokens";

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

export type PersonalResult = { ok: true; token: string } | { ok: false; message: string };

/** Saves the address as unconfirmed and returns the token for the confirmation link. */
export function setPersonalEmail(db: Db, accountId: string, raw: string, now: Date = new Date()): PersonalResult {
  const email = raw.trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, message: "Enter a valid email address." };
  const acc = db.select({ email: accounts.email }).from(accounts).where(eq(accounts.id, accountId)).get();
  if (!acc) return { ok: false, message: "No such account." };
  if (acc.email.toLowerCase() === email)
    return { ok: false, message: "That is already your sign-in email. Use a different one." };
  const taken = db
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      sql`(lower(${accounts.personalEmail}) = ${email} or lower(${accounts.email}) = ${email}) and ${accounts.id} != ${accountId}`,
    )
    .get();
  if (taken) return { ok: false, message: "That address is already used by another account." };
  db.update(accounts)
    .set({ personalEmail: email, personalEmailVerifiedAt: null })
    .where(eq(accounts.id, accountId))
    .run();
  return { ok: true, token: createEmailToken(db, { accountId, email, purpose: "personal_verify", now }) };
}

export function removePersonalEmail(db: Db, accountId: string): void {
  db.update(accounts)
    .set({ personalEmail: null, personalEmailVerifiedAt: null })
    .where(eq(accounts.id, accountId))
    .run();
}

/** A confirmation link, spent: the personal address now counts. */
export function confirmPersonalEmail(db: Db, token: string, now: Date = new Date()): boolean {
  const used = consumeEmailToken(db, token, "personal_verify", now);
  if (!used) return false;
  db.update(accounts).set({ personalEmailVerifiedAt: now }).where(eq(accounts.id, used.accountId)).run();
  return true;
}

/** A one-time sign-in link for a confirmed personal email (15 minutes). Null for an unknown or unconfirmed address. */
export function personalSigninToken(
  db: Db,
  raw: string,
  now: Date = new Date(),
): { accountId: string; email: string; token: string } | null {
  const email = raw.trim().toLowerCase();
  const acc = db
    .select({ id: accounts.id, disabledAt: accounts.disabledAt })
    .from(accounts)
    .where(and(sql`lower(${accounts.personalEmail}) = ${email}`, isNotNull(accounts.personalEmailVerifiedAt)))
    .get();
  if (!acc || acc.disabledAt) return null;
  return {
    accountId: acc.id,
    email,
    token: createEmailToken(db, { accountId: acc.id, email, purpose: "personal_signin", now }),
  };
}

export function consumePersonalSignin(db: Db, token: string, now: Date = new Date()): string | null {
  return consumeEmailToken(db, token, "personal_signin", now)?.accountId ?? null;
}
