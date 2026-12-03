/**
 * Page data for syllabus upload and review.
 */

import "server-only";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { courses, syllabusDocs, type SyllabusDoc } from "@/lib/db/schema";
import { loadExistingCourse } from "@/lib/syllabus/apply";
import { buildDraft, type SyllabusDraft } from "@/lib/syllabus/draft";
import { SyllabusExtractionSchema } from "@/lib/syllabus/extraction-schema";
import { anthropicConfigured } from "@/lib/syllabus/service";
import { getCurrentStudent } from "./courses";

export interface UploadFormData {
  courses: { id: string; code: string; name: string }[];
  anthropicConfigured: boolean;
}

export async function getUploadFormData(): Promise<UploadFormData | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  return {
    courses: db
      .select({ id: courses.id, code: courses.code, name: courses.name })
      .from(courses)
      .where(eq(courses.studentId, student.id))
      .orderBy(asc(courses.code))
      .all(),
    anthropicConfigured: anthropicConfigured(),
  };
}

export type SyllabusDocView = Pick<
  SyllabusDoc,
  "id" | "courseId" | "originalName" | "status" | "error" | "model" | "uploadedAt" | "confirmedAt"
>;

export interface SyllabusReview {
  doc: SyllabusDocView;
  /** The course this syllabus updates (or updated), if any. */
  course: { id: string; code: string; name: string; color: string } | null;
  /** Null unless status is "ready". */
  draft: SyllabusDraft | null;
  anthropicConfigured: boolean;
}

export async function getSyllabusReview(docId: string): Promise<SyllabusReview | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const doc = db
    .select()
    .from(syllabusDocs)
    .where(and(eq(syllabusDocs.id, docId), eq(syllabusDocs.studentId, student.id)))
    .get();
  if (!doc) return null;

  const course = doc.courseId
    ? (db
        .select({ id: courses.id, code: courses.code, name: courses.name, color: courses.color })
        .from(courses)
        .where(and(eq(courses.id, doc.courseId), eq(courses.studentId, student.id)))
        .get() ?? null)
    : null;

  let draft: SyllabusDraft | null = null;
  if (doc.status === "ready") {
    const parsed = SyllabusExtractionSchema.safeParse(doc.rawExtractionJson);
    if (parsed.success) {
      const existing = doc.courseId ? loadExistingCourse(db, student.id, doc.courseId) : null;
      draft = buildDraft(parsed.data, existing);
    }
  }

  const view: SyllabusDocView = {
    id: doc.id,
    courseId: doc.courseId,
    originalName: doc.originalName,
    status: doc.status,
    error: doc.error,
    model: doc.model,
    uploadedAt: doc.uploadedAt,
    confirmedAt: doc.confirmedAt,
  };
  return { doc: view, course, draft, anthropicConfigured: anthropicConfigured() };
}

/** Uploads read but not yet imported, newest first (shown on Courses). */
export async function getPendingSyllabi(): Promise<
  { id: string; originalName: string; status: SyllabusDoc["status"]; courseCode: string | null }[]
> {
  const student = await getCurrentStudent();
  if (!student) return [];
  return db
    .select({
      id: syllabusDocs.id,
      originalName: syllabusDocs.originalName,
      status: syllabusDocs.status,
      courseCode: courses.code,
    })
    .from(syllabusDocs)
    .leftJoin(courses, eq(courses.id, syllabusDocs.courseId))
    .where(and(eq(syllabusDocs.studentId, student.id), ne(syllabusDocs.status, "confirmed")))
    .orderBy(desc(syllabusDocs.uploadedAt))
    .all();
}
