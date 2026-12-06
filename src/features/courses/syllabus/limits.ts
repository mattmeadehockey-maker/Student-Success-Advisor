/**
 * How much one account may put on the server's disk. Each PDF may be 10 MB (checked on upload); these
 * cap how many, so one account can't fill the volume. Plenty for a real student: a handful of syllabi a
 * semester. Discarding an upload frees its place.
 */

import { and, eq, gt, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { syllabusDocs } from "@/shared/db/schema";

export const MAX_UPLOADS_PER_DAY = 20;
export const MAX_STORED_UPLOADS = 60;

export type UploadAllowance = { ok: true } | { ok: false; message: string };

export function uploadAllowance(db: Db, studentId: string, now: Date = new Date()): UploadAllowance {
  const count = (since?: Date) =>
    db
      .select({ n: sql<number>`count(*)` })
      .from(syllabusDocs)
      .where(
        since
          ? and(eq(syllabusDocs.studentId, studentId), gt(syllabusDocs.uploadedAt, since))
          : eq(syllabusDocs.studentId, studentId),
      )
      .get()?.n ?? 0;

  if (count() >= MAX_STORED_UPLOADS)
    return {
      ok: false,
      message: `You have ${MAX_STORED_UPLOADS} syllabi stored, the most this app keeps. Discard ones you no longer need first.`,
    };
  if (count(new Date(now.getTime() - 86_400_000)) >= MAX_UPLOADS_PER_DAY)
    return { ok: false, message: `That's ${MAX_UPLOADS_PER_DAY} uploads in the last day. Try again tomorrow.` };
  return { ok: true };
}
