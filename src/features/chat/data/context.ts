/** Gathers what the chat needs for one student: the fact sheet's input and the empty-screen questions. */

import { studentAudience } from "@/shared/knowledge/store";
import "server-only";
import { and, eq } from "drizzle-orm";
import { supportText } from "@/shared/auth/site-settings";
import { db } from "@/shared/db/client";
import { accountProfiles, courses, type Student } from "@/shared/db/schema";
import { upcomingSchoolDates } from "@/shared/knowledge/school-dates";
import { getStatisticsContext } from "@/shared/data/statistics";
import { loadHistoryTerms } from "@/features/data/transcript/history";
import { currentDegreeReport } from "@/features/data/degree/store";
import { getDegreePlan } from "@/features/data/degree/plan/store";
import { effectiveRow, honorLevels } from "@/shared/gpa";
import { formatDay, ymdInTz } from "@/shared/lib/dates";
import type { BriefInput } from "../lib/brief";
import type { SuggestionInput } from "../lib/suggestions";

function staleNote(notice: { kind: "never" | "failed" | "stale"; at: Date | null } | null, timeZone: string) {
  if (!notice) return null;
  if (notice.kind === "never") return "Canvas grades have never synced, so recent scores may be missing.";
  const when = notice.at ? formatDay(ymdInTz(notice.at, timeZone), { month: "short", day: "numeric" }) : "a while ago";
  return notice.kind === "failed"
    ? `The last Canvas sync failed; grades are from ${when}.`
    : `Canvas grades last synced ${when}, so recent scores may be missing.`;
}

export async function chatContext(
  student: Student,
  semesterId: string | undefined,
): Promise<{
  brief: BriefInput;
  suggestions: SuggestionInput;
  staleNote: string | null;
  /** The semester the facts are for (the one asked for, or the newest with courses). */
  semesterId: string | undefined;
}> {
  const ctx = await getStatisticsContext(semesterId);
  const now = new Date();
  const honors = honorLevels(student.honorsCutoffs);
  const transcript = loadHistoryTerms(db, student.id).map((t) => ({
    name: t.name,
    rows: t.rows.map((r) => {
      const row = effectiveRow(r);
      return { code: row.code, grade: row.grade, credits: row.creditsAttempted };
    }),
  }));
  const note = staleNote(ctx.gradesNotice, ctx.timeZone);
  const p = db.select().from(accountProfiles).where(eq(accountProfiles.studentId, student.id)).get();
  const audience = studentAudience(db, student.id);
  const school = audience.school;
  const degree = currentDegreeReport(db, student.id);
  return {
    brief: {
      firstName: student.firstName,
      now,
      timeZone: ctx.timeZone,
      semesterName: ctx.selected?.name ?? null,
      courses: ctx.courses,
      semesterStart: ctx.semesterStart,
      examKeyDates: ctx.examKeyDates,
      otherSemesters: ctx.otherSemesters,
      transcript,
      cumulativeGpa: ctx.cumulative.gpa,
      cumulativeCredits: ctx.cumulative.credits,
      honors,
      scaleRows: ctx.scaleRows,
      gradesStale: note,
      supportResources: supportText(db),
      profile: {
        school,
        major: p?.major?.trim() || null,
        classYear: p?.classYear ?? null,
        expectedGraduation: p?.expectedGraduation?.trim() || null,
        creditsRequired: student.creditsRequired ?? null,
      },
      schoolDates: upcomingSchoolDates(db, audience, ymdInTz(now, ctx.timeZone)),
      degree: degree
        ? {
            progress: degree.progressJson,
            plan: getDegreePlan(db, student.id),
            readOn: formatDay(ymdInTz(degree.uploadedAt, ctx.timeZone), {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
          }
        : null,
    },
    suggestions: {
      courses: ctx.courses,
      semesterStart: ctx.semesterStart,
      examKeyDates: ctx.examKeyDates,
      cumulativeGpa: ctx.cumulative.gpa,
      honors,
      now,
      timeZone: ctx.timeZone,
      office: school != null,
    },
    staleNote: note,
    semesterId: ctx.selected?.id,
  };
}

/**
 * For a chat opened on a course page: the course's semester, so the facts cover that course in full. Undefined when
 * the course isn't the student's (a forged id is simply ignored) or has no semester.
 */
export function courseSemester(studentId: string, courseId: string): { semesterId: string | undefined } | null {
  const row = db
    .select({ semesterId: courses.semesterId })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
  return row ? { semesterId: row.semesterId ?? undefined } : null;
}
