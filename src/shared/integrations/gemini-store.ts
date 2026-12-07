/** The student's own Gemini API key, encrypted at rest. Same table and key as the Canvas connection. */

import { eq } from "drizzle-orm";
import { studentIntegrations } from "@/shared/db/schema";
import { decryptSecret, encryptSecret } from "@/shared/secrets/crypto";
import type { Conn } from "@/shared/semesters/semesters";

/** The saved key, or null if none is saved (or it can't be decrypted with this key). */
export function readGeminiKey(db: Conn, studentId: string, key: Buffer): string | null {
  const row = db
    .select({ enc: studentIntegrations.geminiKeyEnc })
    .from(studentIntegrations)
    .where(eq(studentIntegrations.studentId, studentId))
    .get();
  return row?.enc ? decryptSecret(row.enc, key) : null;
}

/** Saves a key, or removes it when `apiKey` is null. Doesn't touch the rest of the row. */
export function saveGeminiKey(db: Conn, studentId: string, key: Buffer, apiKey: string | null): void {
  const geminiKeyEnc = apiKey === null ? null : encryptSecret(apiKey, key);
  db.insert(studentIntegrations)
    .values({ studentId, geminiKeyEnc })
    .onConflictDoUpdate({ target: studentIntegrations.studentId, set: { geminiKeyEnc, updatedAt: new Date() } })
    .run();
}
