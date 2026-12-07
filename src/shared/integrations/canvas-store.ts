/**
 * Where each student's Canvas connection is kept: the site address in the clear, the token and the
 * calendar feed link encrypted. Plain functions over a database handle and a key, so they're tested
 * without a server. Callers on the server get the key from `getSecretKey()`.
 */

import { eq } from "drizzle-orm";
import type { Conn } from "@/shared/semesters/semesters";
import { studentIntegrations } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";

export interface CanvasConnection {
  baseUrl: string | null;
  token: string | null;
  icsUrl: string | null;
  /** The course site the feed comes from; null means Canvas (every connection saved before this existed). */
  platform: string | null;
}

/** What to change: a string replaces, null removes, undefined leaves it as it is. */
export type CanvasConnectionPatch = { [K in keyof CanvasConnection]?: string | null };

export const NO_CONNECTION: CanvasConnection = { baseUrl: null, token: null, icsUrl: null, platform: null };

/** The saved connection, or null if this student has never saved (or cleared) one. */
export function readCanvasConnection(db: Conn, studentId: string, key: Buffer): CanvasConnection | null {
  const row = db.select().from(studentIntegrations).where(eq(studentIntegrations.studentId, studentId)).get();
  if (!row || !row.canvasTouched) return null;
  return {
    baseUrl: row.canvasBaseUrl,
    token: row.canvasTokenEnc ? decryptSecret(row.canvasTokenEnc, key) : null,
    icsUrl: row.canvasIcsUrlEnc ? decryptSecret(row.canvasIcsUrlEnc, key) : null,
    platform: row.lmsPlatform,
  };
}

export function saveCanvasConnection(db: Conn, studentId: string, key: Buffer, patch: CanvasConnectionPatch): void {
  const enc = (v: string | null | undefined) =>
    v === undefined ? undefined : v === null ? null : encryptSecret(v, key);
  const values = {
    canvasTouched: true,
    canvasBaseUrl: patch.baseUrl,
    canvasTokenEnc: enc(patch.token),
    canvasIcsUrlEnc: enc(patch.icsUrl),
    lmsPlatform: patch.platform,
  };
  const defined = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
  db.insert(studentIntegrations)
    .values({ studentId, ...defined })
    .onConflictDoUpdate({ target: studentIntegrations.studentId, set: { ...defined, updatedAt: new Date() } })
    .run();
}
