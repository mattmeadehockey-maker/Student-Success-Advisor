/** The student's own Claude API key, encrypted at rest. Same table and key as the Canvas connection. */

import { eq } from "drizzle-orm";
import { studentIntegrations } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";
import type { Conn } from "@/shared/semesters/semesters";

/** The saved key, or null if none is saved (or it can't be decrypted with this key). */
export function readClaudeKey(db: Conn, studentId: string, key: Buffer): string | null {
  const row = db
    .select({ enc: studentIntegrations.anthropicKeyEnc })
    .from(studentIntegrations)
    .where(eq(studentIntegrations.studentId, studentId))
    .get();
  return row?.enc ? decryptSecret(row.enc, key) : null;
}

/** Saves a key, or removes it when `apiKey` is null. Doesn't touch the Canvas connection in the same row. */
export function saveClaudeKey(db: Conn, studentId: string, key: Buffer, apiKey: string | null): void {
  const anthropicKeyEnc = apiKey === null ? null : encryptSecret(apiKey, key);
  db.insert(studentIntegrations)
    .values({ studentId, anthropicKeyEnc })
    .onConflictDoUpdate({ target: studentIntegrations.studentId, set: { anthropicKeyEnc, updatedAt: new Date() } })
    .run();
}
