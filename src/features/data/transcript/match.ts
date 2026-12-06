/**
 * Matches transcript rows to the courses already in the app: same term and same course code. Matching never uses
 * a display name (the official code on both sides), and never guesses: a row with two candidates stays unmatched.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses, semesters, transcriptCourses, transcriptTerms } from "@/shared/db/schema";
import { normalizeCode, termKeyOf } from "./terms";

export interface AppCourseRef {
  id: string;
  /** The official code (never the display name). */
  code: string;
  /** The course's own term text, e.g. "Fall 2025". */
  term: string;
  /** The name of the semester group it is listed under. */
  semesterName: string | null;
}

/** The app course for a transcript row, or null when there is none (or more than one). */
export function matchAppCourse(
  termKey: string | null,
  code: string,
  appCourses: readonly AppCourseRef[],
): AppCourseRef | null {
  if (!termKey) return null;
  const want = normalizeCode(code);
  if (!want) return null;
  const hits = appCourses.filter(
    (c) =>
      normalizeCode(c.code) === want &&
      (termKeyOf(c.term)?.key === termKey || termKeyOf(c.semesterName)?.key === termKey),
  );
  return hits.length === 1 ? hits[0] : null;
}

/** Refreshes every transcript row's link to an app course. Returns how many rows are linked. */
export function linkTranscriptToApp(db: Db, studentId: string): number {
  const appCourses: AppCourseRef[] = db
    .select({ id: courses.id, code: courses.code, term: courses.term, semesterName: semesters.name })
    .from(courses)
    .leftJoin(semesters, eq(semesters.id, courses.semesterId))
    .where(eq(courses.studentId, studentId))
    .all();
  const rows = db
    .select({
      id: transcriptCourses.id,
      code: transcriptCourses.code,
      current: transcriptCourses.matchedCourseId,
      termKey: transcriptTerms.termKey,
    })
    .from(transcriptCourses)
    .innerJoin(transcriptTerms, eq(transcriptTerms.id, transcriptCourses.termId))
    .where(eq(transcriptCourses.studentId, studentId))
    .all();
  let linked = 0;
  for (const r of rows) {
    const id = matchAppCourse(r.termKey, r.code, appCourses)?.id ?? null;
    if (id) linked++;
    if (id !== r.current)
      db.update(transcriptCourses).set({ matchedCourseId: id }).where(eq(transcriptCourses.id, r.id)).run();
  }
  return linked;
}
