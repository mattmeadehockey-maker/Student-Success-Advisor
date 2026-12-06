/**
 * One-time sign-up codes. A code is 16 letters and digits shown as ABCD-EFGH-JKLM-NPQR (80 bits, so it
 * can't be guessed). Only its SHA-256 is stored; the code is shown once, when it is made. No cookies or
 * Next imports here, so tests can run it on an in-memory database.
 */

import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import type { Conn } from "@/shared/semesters/semesters";
import { accounts, invites } from "@/shared/db/schema";

/** No 0/O or 1/I/L, so a code read aloud or from a screenshot is hard to mistype. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 16;
export const DEFAULT_INVITE_DAYS = 7;
export const MAX_INVITE_DAYS = 90;
const DAY_MS = 86_400_000;

/** What was typed, reduced to the letters and digits that count: case, dashes and spaces don't matter. */
export const normalizeCode = (typed: string) => typed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

const hashCode = (typed: string) => createHash("sha256").update(normalizeCode(typed)).digest("hex");

function formatCode(chars: string): string {
  return chars.match(/.{4}/g)!.join("-");
}

export function createInvite(
  db: Db,
  input: { label: string; days?: number; now?: Date },
): { code: string; expiresAt: Date } {
  const now = input.now ?? new Date();
  const days = Math.min(Math.max(input.days ?? DEFAULT_INVITE_DAYS, 1), MAX_INVITE_DAYS);
  const expiresAt = new Date(now.getTime() + days * DAY_MS);
  const chars = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  const code = formatCode(chars);
  db.insert(invites)
    .values({ codeHash: hashCode(code), label: input.label.trim().slice(0, 60) || "(no label)", expiresAt })
    .run();
  return { code, expiresAt };
}

/**
 * Spends a code and returns its id, or null if it is unknown, used, revoked or expired.
 * One UPDATE decides, so two people typing the same code at once can't both get in.
 */
export function consumeInvite(db: Conn, typed: string, now: Date): string | null {
  if (normalizeCode(typed).length !== CODE_LENGTH) return null;
  const row = db
    .update(invites)
    .set({ usedAt: now })
    .where(and(eq(invites.codeHash, hashCode(typed)), isNull(invites.usedAt), gt(invites.expiresAt, now)))
    .returning({ id: invites.id })
    .get();
  return row?.id ?? null;
}

/** Whether a code would be accepted right now, without spending it. */
export function inviteIsValid(db: Conn, typed: string, now: Date): boolean {
  if (normalizeCode(typed).length !== CODE_LENGTH) return false;
  return (
    db
      .select({ id: invites.id })
      .from(invites)
      .where(and(eq(invites.codeHash, hashCode(typed)), isNull(invites.usedAt), gt(invites.expiresAt, now)))
      .get() !== undefined
  );
}

export function markInviteUsedBy(db: Conn, inviteId: string, accountId: string): void {
  db.update(invites).set({ usedByAccountId: accountId }).where(eq(invites.id, inviteId)).run();
}

export type InviteStatus = "unused" | "used" | "expired";

export function listInvites(db: Db, now: Date = new Date()) {
  const rows = db
    .select({
      id: invites.id,
      label: invites.label,
      createdAt: invites.createdAt,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      usedBy: accounts.username,
    })
    .from(invites)
    .leftJoin(accounts, eq(accounts.id, invites.usedByAccountId))
    .orderBy(desc(invites.createdAt))
    .all();
  return rows.map((r) => ({
    ...r,
    status: (r.usedAt ? "used" : r.expiresAt <= now ? "expired" : "unused") as InviteStatus,
  }));
}

/** Deletes an unused invite by its id (or the start of it). Returns how many were removed. A used one stays as a record. */
export function revokeInvite(db: Db, idOrPrefix: string): number {
  const key = idOrPrefix.trim();
  if (key.length < 4) return 0;
  const matches = db
    .select({ id: invites.id, usedAt: invites.usedAt })
    .from(invites)
    .all()
    .filter((r) => r.id.startsWith(key) && !r.usedAt);
  if (matches.length !== 1) return 0;
  db.delete(invites).where(eq(invites.id, matches[0].id)).run();
  return 1;
}
