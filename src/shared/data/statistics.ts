/**
 * Server-side loader for the Statistics page.
 *
 * It reads through the same helpers as the Dashboard (the signed-in student, their course bundles and
 * semesters), so every row is already scoped to one student. All the maths is in src/lib/stats; this
 * file only gathers and hands over the data. `cache` makes the page's sections share one load per
 * request, so each section can sit in its own <Suspense> without repeating the queries.
 */

import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { gradesNotice, type GradesNotice } from "@/features/data/canvas/freshness";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { db } from "@/shared/db/client";
import { keyDates, syncState } from "@/shared/db/schema";
import type { GradeScaleRow } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";
import { summarizeCourse, type CourseBundle } from "@/shared/db/mappers";
import { listJournal } from "@/features/journal/lib/journal";
import { listSemesters } from "@/shared/semesters/semesters";
import { loadFinalGrades, loadHistory, loadHistoryTerms } from "@/features/data/transcript/history";
import { withoutReplaced } from "@/shared/gpa";
import { careerSummary, careerTerms, type CareerSummary, type CareerTerm } from "@/features/insights/lib/history";
import { isAllSemesters } from "@/shared/stats/scope";
import { toStatsCourse as bundleToStats } from "@/shared/stats/from-bundle";
import { cumulativeBase, type CumulativeBase } from "@/features/progress/lib/gpa-path";
import { numberEntries, type JournalEntryView } from "@/features/journal/lib/journal-view";
import type { StatsCourse } from "@/shared/stats/types";
import { allScoredItems, semesterStart } from "@/shared/stats/scored-items";

export interface StatisticsContext {
  /** Whose statistics these are (the cache in stats/memo.ts keeps each student's results apart). */
  studentId: string;
  /** "all" when the student chose All semesters: `courses` then holds every semester's courses. */
  scope: "this" | "all";
  /** The whole career, term by term, and its totals; null in "this" scope or when there is nothing to show. */
  career: { terms: CareerTerm[]; summary: CareerSummary; hasTranscript: boolean } | null;
  timeZone: string;
  /** Every semester, in the student's order. */
  semesters: { id: string; name: string; courseCount: number }[];
  /** The semester being shown, or null when there are no semesters. */
  selected: { id: string; name: string } | null;
  courses: StatsCourse[];
  /** "YYYY-MM-DD" the semester's weeks count from; null with no courses. */
  semesterStart: string | null;
  /** The student's letter cutoffs and GPA points (their own, or the defaults). */
  scaleRows: GradeScaleRow[];
  /** Exam dates ("YYYY-MM-DD") from the semester's key dates; the Calendar counts them toward busy weeks. */
  examDates: string[];
  /** The same exams with their course and title, for the early warning before an exam. */
  examKeyDates: { courseId: string; title: string; date: string }[];
  /** Every other semester that has courses, in the student's order, for comparing GPA over time. */
  otherSemesters: { id: string; name: string; courses: StatsCourse[]; semesterStart: string | null }[];
  /** The cumulative GPA today over every course, with the hand-entered earlier GPA: the start of the GPA path. */
  cumulative: CumulativeBase;
  /** Every journal entry the student has written, numbered oldest first. */
  journal: JournalEntryView[];
  /** All the student's courses (any semester), to name the courses an entry is about. */
  allCourses: { id: string; code: string; name: string; color: string; semesterId: string | null }[];
  /** Set when the Canvas grades may be out of date (token connected but not synced lately); null otherwise. */
  gradesNotice: GradesNotice | null;
  /** How many graded scores the semester has. Used for the confidence labels. */
  scoredCount: number;
}

/**
 * `semesterId` comes from the page's address (?semester=…). An unknown or missing one falls back to the
 * newest semester that has courses, which is the one the Dashboard calls the current semester.
 */
export const getStatisticsContext = cache(async (semesterId?: string): Promise<StatisticsContext> => {
  const student = await getCurrentStudent();
  const bundles = await getCourseBundles(student.id);
  // A finished course's final grade from the transcript, so every GPA figure counts it the way the registrar does.
  const finals = loadFinalGrades(db, student.id);
  const toStatsCourse = (b: CourseBundle): StatsCourse => ({ ...bundleToStats(b), final: finals.get(b.id) ?? null });
  const semesters = listSemesters(db, student.id).map((s) => ({
    id: s.id,
    name: s.name,
    courseCount: bundles.filter((b) => b.semesterId === s.id).length,
  }));
  const picked =
    semesters.find((s) => s.id === semesterId) ?? semesters.find((s) => s.courseCount > 0) ?? semesters[0] ?? null;
  const all = isAllSemesters(semesterId);
  const courses = all
    ? bundles.map(toStatsCourse)
    : picked
      ? bundles.filter((b) => b.semesterId === picked.id).map(toStatsCourse)
      : [];
  const start = semesterStart(courses);
  const courseIds = courses.map((c) => c.id);
  // Only this student's courses (an empty list means no rows, not "all rows").
  const examKeyDates = courseIds.length
    ? db
        .select({ courseId: keyDates.courseId, title: keyDates.title, date: keyDates.date, type: keyDates.type })
        .from(keyDates)
        .where(inArray(keyDates.courseId, courseIds))
        .all()
        .filter((k) => k.type === "exam")
        .map((k) => ({ courseId: k.courseId, title: k.title, date: k.date }))
    : [];
  const examDates = examKeyDates.map((k) => k.date);
  const otherSemesters = all
    ? []
    : semesters
        .filter((s) => s.id !== picked?.id && s.courseCount > 0)
        .map((s) => {
          const other = bundles.filter((b) => b.semesterId === s.id).map(toStatsCourse);
          return { id: s.id, name: s.name, courses: other, semesterStart: semesterStart(other) };
        });

  const scaleRows = studentScale(db, student.id);
  const prior =
    student.priorGpa !== null && student.priorCredits !== null
      ? { gpa: student.priorGpa, credits: student.priorCredits }
      : null;
  // With a transcript, its history is the "earlier GPA" and the app courses it already counts are left out.
  const history = loadHistory(db, student.id, scaleRows);
  const cumulative = history
    ? cumulativeBase(withoutReplaced(bundles.map(toStatsCourse), history), scaleRows, history.prior, "transcript")
    : cumulativeBase(bundles.map(toStatsCourse), scaleRows, prior);

  const gradeSync = db
    .select({ at: syncState.lastSyncedAt, error: syncState.lastError })
    .from(syncState)
    .where(and(eq(syncState.studentId, student.id), eq(syncState.source, "canvas")))
    .get();
  const status = canvasConnectionStatus(student.id);
  const notice = gradesNotice({
    tokenConfigured: !!status.siteHost && status.tokenSet,
    lastSyncedAt: gradeSync?.at ?? null,
    lastError: gradeSync?.error ?? null,
    now: Date.now(),
  });

  let career: StatisticsContext["career"] = null;
  if (all) {
    const termRows = loadHistoryTerms(db, student.id);
    const rows = termRows.flatMap((t) => t.rows);
    const terms = careerTerms({
      history: termRows,
      app: semesters
        .filter((s) => s.courseCount > 0)
        .map((s) => ({
          id: s.id,
          name: s.name,
          courses: bundles
            .filter((b) => b.semesterId === s.id)
            .map((b) => ({
              id: b.id,
              code: b.code,
              targetGrade: b.targetGrade,
              gradedCredits: b.gradedCredits,
              letter: summarizeCourse(b, new Date()).current.letter,
              term: b.term,
            })),
        })),
      scale: scaleRows,
      summary: history,
    });
    career = { terms, summary: careerSummary(terms, rows, scaleRows), hasTranscript: rows.length > 0 };
  }

  return {
    studentId: student.id,
    scope: all ? "all" : "this",
    career,
    timeZone: student.timezone,
    semesters,
    selected: picked ? { id: picked.id, name: picked.name } : null,
    courses,
    semesterStart: start,
    scaleRows,
    cumulative,
    examDates,
    examKeyDates,
    otherSemesters,
    journal: numberEntries(listJournal(db, student.id), student.timezone),
    allCourses: bundles.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      color: b.color,
      semesterId: b.semesterId,
    })),
    gradesNotice: notice,
    scoredCount: allScoredItems(courses, { timeZone: student.timezone, semesterStart: start }).length,
  };
});
