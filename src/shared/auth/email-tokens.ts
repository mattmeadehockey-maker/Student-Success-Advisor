/**
 * Links we email: "confirm your address" and "reset your password". The link carries a random token; only its
 * SHA-256 is stored, like sessions. Each is single use and short-lived, and making a new one cancels the older
 * unused ones of the same kind. No cookies or Next imports here, so tests run it on an in-memory database.
 */

import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, emailTokens, type EmailTokenPurpose } from "@/shared/db/schema";
import { hashToken } from "./accounts";

export const TOKEN_TTL_MS: Record<EmailTokenPurpose, number> = {
  verify: 24 * 3_600_000,
  reset: 3_600_000,
  personal_verify: 24 * 3_600_000,
  personal_signin: 15 * 60_000,
  export: 30 * 24 * 3_600_000,
};

/** Makes a token for the account's current address and returns it (to put in the link). */
export function createEmailToken(
  db: Db,
  input: { accountId: string; email: string; purpose: EmailTokenPurpose; now?: Date },
): string {
  const now = input.now ?? new Date();
  const token = randomBytes(32).toString("base64url");
  db.transaction((tx) => {
    // Only the newest link of each kind works.
    tx.update(emailTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(emailTokens.accountId, input.accountId),
          eq(emailTokens.purpose, input.purpose),
          isNull(emailTokens.usedAt),
        ),
      )
      .run();
    tx.insert(emailTokens)
      .values({
        id: hashToken(token),
        accountId: input.accountId,
        purpose: input.purpose,
        email: input.email,
        createdAt: now,
        expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[input.purpose]),
      })
      .run();
  });
  return token;
}

const live = (token: string, purpose: EmailTokenPurpose, now: Date) =>
  and(
    eq(emailTokens.id, hashToken(token)),
    eq(emailTokens.purpose, purpose),
    isNull(emailTokens.usedAt),
    gt(emailTokens.expiresAt, now),
  );

const sane = (token: string) => typeof token === "string" && token.length >= 20 && token.length <= 100;

/**
 * Who a token is for, without spending it, or null if it's unknown, used or expired. A verify token also
 * stops working once the account's address has changed since it was sent.
 */
export function peekEmailToken(
  db: Db,
  token: string,
  purpose: EmailTokenPurpose,
  now: Date = new Date(),
): { accountId: string; username: string; email: string } | null {
  if (!sane(token)) return null;
  const row = db
    .select({
      accountId: accounts.id,
      username: accounts.username,
      email: accounts.email,
      personal: accounts.personalEmail,
      sentTo: emailTokens.email,
    })
    .from(emailTokens)
    .innerJoin(accounts, eq(accounts.id, emailTokens.accountId))
    .where(live(token, purpose, now))
    .get();
  if (!row) return null;
  // A link to a personal address (or an export link, sent to either) is good while it matches one of the account's addresses.
  const sent = row.sentTo.toLowerCase();
  const addresses = purpose === "verify" || purpose === "reset" ? [row.email] : [row.email, row.personal ?? ""];
  if (!addresses.some((a) => a.toLowerCase() === sent)) return null;
  return { accountId: row.accountId, username: row.username, email: row.email };
}

/** Spends a token: one UPDATE decides, so the same link opened twice at once only works once. */
export function consumeEmailToken(
  db: Db,
  token: string,
  purpose: EmailTokenPurpose,
  now: Date = new Date(),
): { accountId: string } | null {
  if (!peekEmailToken(db, token, purpose, now)) return null;
  const row = db
    .update(emailTokens)
    .set({ usedAt: now })
    .where(live(token, purpose, now))
    .returning({ accountId: emailTokens.accountId })
    .get();
  return row ?? null;
}

export function markEmailVerified(db: Db, accountId: string, now: Date = new Date()): void {
  db.update(accounts)
    .set({ emailVerifiedAt: now })
    .where(and(eq(accounts.id, accountId), isNull(accounts.emailVerifiedAt)))
    .run();
}

/** A verify link, consumed: marks the address confirmed. Returns the account, or null if the link is no good. */
export function confirmEmailWithToken(db: Db, token: string, now: Date = new Date()): { accountId: string } | null {
  const used = consumeEmailToken(db, token, "verify", now);
  if (used) markEmailVerified(db, used.accountId, now);
  return used;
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

/**
 * Changes an unconfirmed account's address (a typo at sign-up). Refused once confirmed (Settings would need the
 * password for that) or if another account has the address. Older verify links stop working.
 */
export function changeUnverifiedEmail(
  db: Db,
  accountId: string,
  email: string,
): { ok: true } | { ok: false; message: string } {
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!account) return { ok: false, message: "You're not signed in." };
  if (account.emailVerifiedAt) return { ok: false, message: "Your email is already confirmed." };
  const other = findAccountByEmail(db, email);
  if (other && other.id !== accountId) return { ok: false, message: "An account with that email already exists." };
  try {
    db.update(accounts).set({ email: email.trim() }).where(eq(accounts.id, accountId)).run();
  } catch {
    return { ok: false, message: "An account with that email already exists." };
  }
  return { ok: true };
}
