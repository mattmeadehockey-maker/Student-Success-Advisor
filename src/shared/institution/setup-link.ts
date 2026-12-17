/**
 * A setup link: a private, expiring address an institution's IT contact opens (no account) to enter the institution's connection
 * settings. Only the token's SHA-256 is stored. The link can change connection settings and nothing else: it cannot
 * turn the advisor view on, read a student, or add an advisor. No Next imports.
 */

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lte } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { institutionSetupLinks, institutions } from "@/shared/db/schema";

export const SETUP_LINK_DAYS = 14;
export const SETUP_TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes a link for an institution (older links stay valid until they expire or are revoked). Returns the token once. */
export function createSetupLink(
  db: Db,
  institutionId: string,
  now: Date = new Date(),
): { token: string; expiresAt: Date } {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SETUP_LINK_DAYS * 86_400_000);
  db.delete(institutionSetupLinks).where(lte(institutionSetupLinks.expiresAt, now)).run();
  db.insert(institutionSetupLinks)
    .values({ institutionId, tokenHash: hash(token), expiresAt })
    .run();
  return { token, expiresAt };
}

/** The institution a live token belongs to, or null (bad, expired, revoked, or the license ended). */
export function institutionForSetupToken(
  db: Db,
  token: string,
  now: Date = new Date(),
): { id: string; name: string } | null {
  if (!SETUP_TOKEN.test(token)) return null;
  const row = db
    .select({ id: institutions.id, name: institutions.name, status: institutions.status })
    .from(institutionSetupLinks)
    .innerJoin(institutions, eq(institutionSetupLinks.institutionId, institutions.id))
    .where(and(eq(institutionSetupLinks.tokenHash, hash(token)), gt(institutionSetupLinks.expiresAt, now)))
    .get();
  return row && row.status !== "ended" && row.status !== "closed" && row.status !== "closing" ? { id: row.id, name: row.name } : null;
}

export function revokeSetupLinks(db: Db, institutionId: string): void {
  db.delete(institutionSetupLinks).where(eq(institutionSetupLinks.institutionId, institutionId)).run();
}
