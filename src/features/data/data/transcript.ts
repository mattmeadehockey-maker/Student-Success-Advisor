/**
 * Page data for the transcript: the upload screen, the review screen. Every read is scoped to the signed-in
 * student through getCurrentStudent.
 */

import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { courseLabel, withCourseLabel } from "@/shared/lib/course-name";
import { geminiConfigured } from "@/shared/gemini/config";
import { db } from "@/shared/db/client";
import { summarizeCourse } from "@/shared/db/mappers";
import {
  transcriptCourses,
  transcriptImports,
  transcriptTerms,
  type TranscriptCourse,
  type TranscriptImport,
} from "@/shared/db/schema";
import { effectiveRow, summarizeHistory, transcriptTotals, type GradeScaleRow } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";
import { TranscriptDraftSchema, type TranscriptDraft } from "@/features/data/transcript/draft";
import { careerTerms } from "@/features/insights/lib/history";
import { loadHistoryRows, loadHistoryTerms } from "@/features/data/transcript/history";
import { linkTranscriptToApp } from "@/features/data/transcript/match";
import { crossCheckRow, type AppValues, type RowCheck } from "@/features/data/transcript/crosscheck";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";

export interface TranscriptSettingsData {
  geminiKeySet: boolean;
  /** The transcript that is live now, if any. */
  applied: {
    id: string;
    fileName: string;
    appliedAt: Date | null;
    terms: number;
    courses: number;
    program: string | null;
  } | null;
  /** Drafts that were read or started but not applied, newest first. */
  drafts: Pick<TranscriptImport, "id" | "fileName" | "status" | "uploadedAt" | "error">[];
}

export async function getTranscriptSettings(): Promise<TranscriptSettingsData> {
  const student = await getCurrentStudent();
  const imports = db
    .select()
    .from(transcriptImports)
    .where(eq(transcriptImports.studentId, student.id))
    .orderBy(desc(transcriptImports.uploadedAt))
    .all();
  const live = imports.find((i) => i.status === "applied") ?? null;
  const count = (table: typeof transcriptTerms | typeof transcriptCourses) =>
    db
      .select({ n: sql<number>`count(*)` })
      .from(table)
      .where(eq(table.studentId, student.id))
      .get()?.n ?? 0;
  return {
    geminiKeySet: geminiConfigured(student.id),
    applied: live
      ? {
          id: live.id,
          fileName: live.fileName,
          appliedAt: live.appliedAt,
          terms: count(transcriptTerms),
          courses: count(transcriptCourses),
          program: live.program,
        }
      : null,
    drafts: imports.filter((i) => i.status !== "applied"),
  };
}

export interface TranscriptReview {
  id: string;
  fileName: string;
  status: TranscriptImport["status"];
  error: string | null;
  draft: TranscriptDraft | null;
  scaleRows: GradeScaleRow[];
  geminiKeySet: boolean;
}

export async function getTranscriptReview(importId: string): Promise<TranscriptReview | null> {
  const student = await getCurrentStudent();
  const row = db
    .select()
    .from(transcriptImports)
    .where(and(eq(transcriptImports.id, importId), eq(transcriptImports.studentId, student.id)))
    .get();
  if (!row) return null;
  const parsed = row.status === "ready" ? TranscriptDraftSchema.safeParse(row.rawExtractionJson) : null;
  return {
    id: row.id,
    fileName: row.fileName,
    status: row.status,
    error: row.error,
    draft: parsed?.success ? parsed.data : null,
    scaleRows: studentScale(db, student.id),
    geminiKeySet: geminiConfigured(student.id),
  };
}

export interface PastCourseView {
  id: string;
  /** The name to show: the display name if the student set one, otherwise the official code. */
  code: string;
  officialCode: string;
  displayName: string | null;
  title: string;
  grade: string | null;
  gradeType: TranscriptCourse["gradeType"];
  creditsAttempted: number;
  creditsEarned: number;
  /** The student's own note, if any. */
  notes: string | null;
  /** True for a course the student added or changed by hand. */
  manual: boolean;
  /** The app course this row matched (same term and official code), shown by its label. */
  matched: { id: string; label: string } | null;
  /** Differences from that course and what the student decided about each; null with no match or no difference. */
  check: RowCheck | null;
}

/** The app's own letter and credits for each course, from the grade engine (the official code is kept; the label is for display). */
export async function getAppValues(studentId: string): Promise<Map<string, AppValues & { label: string }>> {
  const now = new Date();
  const bundles = await getCourseBundles(studentId);
  return new Map(
    bundles.map((b) => [
      b.id,
      { letter: summarizeCourse(b, now).current.letter, gradedCredits: b.gradedCredits, label: courseLabel(b) },
    ]),
  );
}

export interface PastTermView {
  id: string;
  name: string;
  /** Where the student dragged it, or null until they reorder. */
  position: number | null;
  /** The term's GPA and credits earned, from its rows (with the student's choices applied). */
  gpa: number | null;
  /** The GPA after this term and every earlier one on the transcript; null until a graded course has counted. */
  cumulativeGpa: number | null;
  creditsEarned: number;
  courses: PastCourseView[];
}

/** Every past term of the live transcript, oldest first, with the rows labelled the way the rest of the app labels courses. */
export async function getTranscriptHistory(): Promise<{
  terms: PastTermView[];
  /** Differences between the transcript and the app that nobody has decided yet. */
  openMismatches: number;
  /** The whole transcript added up (completed terms only), beside the cumulative GPA the transcript printed. */
  summary: { gpa: number | null; creditsEarned: number; gpaCredits: number; printedGpa: number | null } | null;
  /** Differences where the student kept the app's value instead of the transcript's. */
  overridden: number;
}> {
  const student = await getCurrentStudent();
  // Courses may have been added or changed since the transcript was applied, so refresh the links first (cheap; writes only on a change).
  linkTranscriptToApp(db, student.id);
  const scale = studentScale(db, student.id);
  const app = await getAppValues(student.id);
  const terms = db
    .select()
    .from(transcriptTerms)
    .where(eq(transcriptTerms.studentId, student.id))
    .orderBy(asc(transcriptTerms.sortKey), asc(transcriptTerms.name))
    .all();
  const rows = db
    .select()
    .from(transcriptCourses)
    .where(eq(transcriptCourses.studentId, student.id))
    .orderBy(asc(transcriptCourses.position))
    .all();
  let openMismatches = 0;
  let overridden = 0;
  // The cumulative GPA after each term, from the transcript alone (the same maths as the Statistics career view).
  const cumulative = new Map(
    careerTerms({ history: loadHistoryTerms(db, student.id), app: [], scale, summary: null }).map((c) => [
      c.key,
      c.cumulativeGpa,
    ]),
  );
  const view = terms
    .map((t) => {
      const mine = rows.filter((c) => c.termId === t.id);
      const totals = transcriptTotals(mine.map(effectiveRow), scale);
      return { t, gpa: totals.gpa, creditsEarned: totals.creditsEarned };
    })
    .map(({ t, gpa, creditsEarned }) => ({
      id: t.id,
      name: t.name,
      position: t.position,
      gpa,
      cumulativeGpa: cumulative.get(t.termKey ?? `t:${t.id}`) ?? null,
      creditsEarned,
      courses: rows
        // A row still in progress that matches a current course is that course: it shows on the Dashboard, not here twice.
        .filter(
          (c) =>
            c.termId === t.id && !(c.gradeType === "in-progress" && c.matchedCourseId && app.has(c.matchedCourseId)),
        )
        .map((c): PastCourseView => {
          const labelled = withCourseLabel(c);
          const hit = c.matchedCourseId ? app.get(c.matchedCourseId) : undefined;
          const found = hit ? crossCheckRow(c, hit, scale) : null;
          const check = found && (found.grade || found.credits) ? found : null;
          if (check) {
            openMismatches += check.open;
            overridden += check.overridden;
          }
          // What counts: the transcript's value, or the app's when the student kept it (the badge says which).
          const counted = effectiveRow(c);
          return {
            id: c.id,
            code: labelled.code,
            officialCode: labelled.officialCode,
            displayName: c.displayName,
            title: c.title,
            grade: counted.grade,
            gradeType: c.gradeType,
            creditsAttempted: counted.creditsAttempted,
            creditsEarned: counted.creditsEarned,
            notes: c.notes,
            manual: c.manual,
            matched: hit && c.matchedCourseId ? { id: c.matchedCourseId, label: hit.label } : null,
            check,
          };
        }),
    }))
    .filter((t) => t.courses.length > 0);
  const all = summarizeHistory(loadHistoryRows(db, student.id), scale);
  const printed = [...terms].reverse().find((t) => t.statedCumulative?.gpa != null)?.statedCumulative?.gpa ?? null;
  return {
    terms: view,
    openMismatches,
    overridden,
    summary:
      all.rowCount > 0
        ? {
            gpa: all.totals.gpa,
            creditsEarned: all.totals.creditsEarned,
            gpaCredits: all.totals.gpaCredits,
            printedGpa: printed,
          }
        : null,
  };
}
