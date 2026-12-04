/**
 * Page data for the transcript: the upload screen, the review screen. Every read is scoped to the signed-in
 * student through getCurrentStudent.
 */

import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { withCourseLabel } from "@/lib/course-name";
import { claudeConfigured } from "@/lib/claude/config";
import { db } from "@/lib/db/client";
import {
  transcriptCourses,
  transcriptImports,
  transcriptTerms,
  type TranscriptCourse,
  type TranscriptImport,
} from "@/lib/db/schema";
import type { GradeScaleRow } from "@/lib/gpa";
import { studentScale } from "@/lib/gpa-store";
import { TranscriptDraftSchema, type TranscriptDraft } from "@/lib/transcript/draft";
import { getCurrentStudent } from "./courses";

export interface TranscriptSettingsData {
  claudeKeySet: boolean;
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
    claudeKeySet: claudeConfigured(student.id),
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
  claudeKeySet: boolean;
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
    claudeKeySet: claudeConfigured(student.id),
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
}

export interface PastTermView {
  id: string;
  name: string;
  courses: PastCourseView[];
}

/** Every past term of the live transcript, oldest first, with the rows labelled the way the rest of the app labels courses. */
export async function getTranscriptHistory(): Promise<{ terms: PastTermView[] }> {
  const student = await getCurrentStudent();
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
  return {
    terms: terms.map((t) => ({
      id: t.id,
      name: t.name,
      courses: rows
        .filter((c) => c.termId === t.id)
        .map((c) => {
          const labelled = withCourseLabel(c);
          return {
            id: c.id,
            code: labelled.code,
            officialCode: labelled.officialCode,
            displayName: c.displayName,
            title: c.title,
            grade: c.grade,
            gradeType: c.gradeType,
            creditsAttempted: c.creditsAttempted,
            creditsEarned: c.creditsEarned,
          };
        }),
    })),
  };
}
