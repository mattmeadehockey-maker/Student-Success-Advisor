/** Reads left "extracting" by a restart or crash: after 15 minutes they're marked failed so the student can retry. */

import { and, eq, lt } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { degreeReports, syllabusDocs, transcriptImports } from "@/shared/db/schema";

export const STUCK_AFTER_MS = 15 * 60_000;
export const INTERRUPTED = "Reading was interrupted. Try again.";

export function sweepStuckExtractions(db: Db, now: Date): void {
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MS);
  db.update(syllabusDocs)
    .set({ status: "failed", error: INTERRUPTED })
    .where(and(eq(syllabusDocs.status, "extracting"), lt(syllabusDocs.uploadedAt, cutoff)))
    .run();
  db.update(transcriptImports)
    .set({ status: "failed", error: INTERRUPTED })
    .where(and(eq(transcriptImports.status, "extracting"), lt(transcriptImports.uploadedAt, cutoff)))
    .run();
  db.update(degreeReports)
    .set({ status: "failed", error: INTERRUPTED })
    .where(and(eq(degreeReports.status, "extracting"), lt(degreeReports.uploadedAt, cutoff)))
    .run();
}
