/**
 * Read-only share links: a student gives an advisor or a parent a secret address that shows their grades for seven
 * days. Only a hash of the token is stored, a link can be ended at once, and it expires on its own. The page behind it
 * (src/app/share/[token]) shows course cards and GPA figures only. No Next imports, so tests use an in-memory database.
 */

import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { shareLinks } from "@/shared/db/schema";

export const SHARE_DAYS = 7;
const DAY = 24 * 60 * 60_000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Most live links a student can have at once. */
export const MAX_LIVE_LINKS = 5;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export interface ShareLinkRow {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  lastViewedAt: Date | null;
}

/** Makes a link that works for SHARE_DAYS. Returns its token (not stored, so shown once), or null at the limit. */
export function createShareLink(
  db: Db,
  studentId: string,
  now: Date = new Date(),
): { token: string; expiresAt: Date } | null {
  if (listLiveShareLinks(db, studentId, now).length >= MAX_LIVE_LINKS) return null;
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SHARE_DAYS * DAY);
  db.insert(shareLinks)
    .values({ studentId, tokenHash: hashToken(token), expiresAt, createdAt: now })
    .run();
  return { token, expiresAt };
}

/** The links still working for a student, newest first. */
export function listLiveShareLinks(db: Db, studentId: string, now: Date = new Date()): ShareLinkRow[] {
  return db
    .select({
      id: shareLinks.id,
      createdAt: shareLinks.createdAt,
      expiresAt: shareLinks.expiresAt,
      lastViewedAt: shareLinks.lastViewedAt,
    })
    .from(shareLinks)
    .where(and(eq(shareLinks.studentId, studentId), isNull(shareLinks.revokedAt), gt(shareLinks.expiresAt, now)))
    .orderBy(desc(shareLinks.createdAt))
    .all();
}

/** Ends one of this student's links. Another student's id changes nothing. */
export function revokeShareLink(db: Db, studentId: string, id: string, now: Date = new Date()): void {
  db.update(shareLinks)
    .set({ revokedAt: now })
    .where(and(eq(shareLinks.id, id), eq(shareLinks.studentId, studentId), isNull(shareLinks.revokedAt)))
    .run();
}

/** Ends all of this student's links. */
export function revokeAllShareLinks(db: Db, studentId: string, now: Date = new Date()): void {
  db.update(shareLinks)
    .set({ revokedAt: now })
    .where(and(eq(shareLinks.studentId, studentId), isNull(shareLinks.revokedAt)))
    .run();
}

/** Who a link shows, when it is live (right shape, known, not ended, not expired); counts the view. Otherwise null. */
export function openShareLink(
  db: Db,
  token: string,
  now: Date = new Date(),
): { studentId: string; expiresAt: Date } | null {
  if (!TOKEN.test(token)) return null;
  const row = db
    .select({ id: shareLinks.id, studentId: shareLinks.studentId, expiresAt: shareLinks.expiresAt })
    .from(shareLinks)
    .where(and(eq(shareLinks.tokenHash, hashToken(token)), isNull(shareLinks.revokedAt), gt(shareLinks.expiresAt, now)))
    .get();
  if (!row) return null;
  db.update(shareLinks).set({ lastViewedAt: now }).where(eq(shareLinks.id, row.id)).run();
  return { studentId: row.studentId, expiresAt: row.expiresAt };
}
