/**
 * The student's saved transcript rows as the GPA maths wants them. No server-only code, so loaders and tests can
 * both use it; every read is scoped to the student.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/lib/db/connection";
import { transcriptCourses } from "@/lib/db/schema";
import { summarizeHistory, type GradeScaleRow, type HistoryRow, type HistorySummary } from "@/lib/gpa";

export function loadHistoryRows(db: Db, studentId: string): HistoryRow[] {
  return db
    .select()
    .from(transcriptCourses)
    .where(eq(transcriptCourses.studentId, studentId))
    .all()
    .map((c) => ({
      code: c.code,
      grade: c.grade,
      gradeType: c.gradeType,
      creditsAttempted: c.creditsAttempted,
      creditsEarned: c.creditsEarned,
      matchedCourseId: c.matchedCourseId,
      gradeChoice: c.gradeChoice,
      gradeOverride: c.gradeOverride,
      creditsChoice: c.creditsChoice,
      creditsOverride: c.creditsOverride,
    }));
}

/** The transcript history's totals and the app courses it already counts, or null when no transcript is imported. */
export function loadHistory(db: Db, studentId: string, scale: readonly GradeScaleRow[]): HistorySummary | null {
  const rows = loadHistoryRows(db, studentId);
  return rows.length > 0 ? summarizeHistory(rows, scale) : null;
}
