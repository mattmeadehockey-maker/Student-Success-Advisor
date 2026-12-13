/**
 * A setup link: a private, expiring address a school's IT contact opens (no account) to enter the school's connection
 * settings. Only the token's SHA-256 is stored. The link can change connection settings and nothing else: it cannot
 * turn the advisor view on, read a student, or add an advisor. No Next imports.
 */

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { schoolSetupLinks, schools } from "@/shared/db/schema";

export const SETUP_LINK_DAYS = 14;
export const SETUP_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes a link for a school (older links stay valid until they expire or are revoked). Returns the token once. */
export function createSetupLink(db: Db, schoolId: string, now: Date = new Date()): { token: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SETUP_LINK_DAYS * 86_400_000);
  db.delete(schoolSetupLinks).where(lte(schoolSetupLinks.expiresAt, now)).run();
  db.insert(schoolSetupLinks)
    .values({ schoolId, tokenHash: hash(token), expiresAt })
    .run();
  return { token, expiresAt };
}

/** The school a live token belongs to, or null (bad, expired, revoked, or the license ended). */
export function schoolForSetupToken(
  db: Db,
  token: string,
  now: Date = new Date(),
): { id: string; name: string } | null {
  if (!SETUP_TOKEN.test(token)) return null;
  const row = db
    .select({ id: schools.id, name: schools.name, status: schools.status })
    .from(schoolSetupLinks)
    .innerJoin(schools, eq(schoolSetupLinks.schoolId, schools.id))
    .where(and(eq(schoolSetupLinks.tokenHash, hash(token)), gt(schoolSetupLinks.expiresAt, now)))
    .get();
  return row && row.status !== "ended" ? { id: row.id, name: row.name } : null;
}

export function revokeSetupLinks(db: Db, schoolId: string): void {
  db.delete(schoolSetupLinks).where(eq(schoolSetupLinks.schoolId, schoolId)).run();
}
