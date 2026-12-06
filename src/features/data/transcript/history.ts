/**
 * The student's saved transcript rows as the GPA maths wants them. No server-only code, so loaders and tests can
 * both use it; every read is scoped to the student.
 */

import { asc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { transcriptCourses, transcriptTerms } from "@/shared/db/schema";
import type { HistoryTermInput } from "@/features/insights/lib/history";
import { summarizeHistory, type GradeScaleRow, type HistoryRow, type HistorySummary } from "@/shared/gpa";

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

/** The saved terms with their rows, oldest first, for career statistics. */
export function loadHistoryTerms(db: Db, studentId: string): HistoryTermInput[] {
  const terms = db
    .select()
    .from(transcriptTerms)
    .where(eq(transcriptTerms.studentId, studentId))
    .orderBy(asc(transcriptTerms.sortKey), asc(transcriptTerms.name))
    .all();
  const rows = db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, studentId)).all();
  return terms.map((t) => ({
    id: t.id,
    name: t.name,
    termKey: t.termKey,
    sortKey: t.sortKey,
    rows: rows.filter((c) => c.termId === t.id),
  }));
}
