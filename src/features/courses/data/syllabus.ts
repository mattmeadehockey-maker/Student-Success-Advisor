/**
 * Page data for syllabus upload and review.
 */

import { courseLabel, withCourseLabel } from "@/shared/lib/course-name";
import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { courses, syllabusDocs, type SyllabusDoc } from "@/shared/db/schema";
import { listSemesters } from "@/shared/semesters/semesters";
import { loadExistingCourse } from "@/features/courses/syllabus/apply";
import { buildDraft, type SyllabusDraft } from "@/features/courses/syllabus/draft";
import { offerFor } from "@/features/courses/syllabus/shared-setup";
import type { SharedOffer } from "@/features/courses/syllabus/shared-setup-apply";
import { studentSchool } from "@/shared/knowledge/store";
import { SyllabusExtractionSchema } from "@/features/courses/syllabus/extraction-schema";
import { geminiConfigured } from "@/shared/gemini/config";
import { getCurrentStudent } from "@/shared/data/courses";

export interface UploadFormData {
  studentId: string;
  courses: { id: string; code: string; name: string }[];
  semesters: { id: string; name: string }[];
  geminiConfigured: boolean;
}

export async function getUploadFormData(): Promise<UploadFormData | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  return {
    studentId: student.id,
    courses: db
      .select({ id: courses.id, code: courses.code, displayName: courses.displayName, name: courses.name })
      .from(courses)
      .where(eq(courses.studentId, student.id))
      .orderBy(asc(courses.code))
      .all()
      .map(withCourseLabel),
    semesters: listSemesters(db, student.id).map((s) => ({ id: s.id, name: s.name })),
    geminiConfigured: geminiConfigured(student.id),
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
  geminiConfigured: boolean;
  /** A setup classmates shared for this section and term, if any. */
  offer: SharedOffer | null;
  /** Whether the student has a school on their profile, which sharing needs. */
  hasSchool: boolean;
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
        .select({
          id: courses.id,
          code: courses.code,
          displayName: courses.displayName,
          name: courses.name,
          color: courses.color,
        })
        .from(courses)
        .where(and(eq(courses.id, doc.courseId), eq(courses.studentId, student.id)))
        .get() ?? null)
    : null;
  const shownCourse = course ? withCourseLabel(course) : null;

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
  return {
    doc: view,
    course: shownCourse,
    draft,
    geminiConfigured: geminiConfigured(student.id),
    offer: draft ? offerFor(db, student.id, draft) : null,
    hasSchool: studentSchool(db, student.id) !== null,
  };
}

export interface SyllabusListItem {
  id: string;
  originalName: string;
  status: SyllabusDoc["status"];
  courseId: string | null;
  courseCode: string | null;
  courseColor: string | null;
  /** "Imported Dec 3" or "Uploaded Dec 3", in the student's time zone. */
  when: string;
}

/** Every syllabus uploaded, newest first; optionally only one course's. */
async function listSyllabi(courseId?: string): Promise<SyllabusListItem[]> {
  const student = await getCurrentStudent();
  if (!student) return [];
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: student.timezone });
  return db
    .select({
      id: syllabusDocs.id,
      originalName: syllabusDocs.originalName,
      status: syllabusDocs.status,
      courseId: syllabusDocs.courseId,
      courseCode: courses.code,
      courseDisplayName: courses.displayName,
      courseColor: courses.color,
      uploadedAt: syllabusDocs.uploadedAt,
      confirmedAt: syllabusDocs.confirmedAt,
    })
    .from(syllabusDocs)
    .leftJoin(courses, eq(courses.id, syllabusDocs.courseId))
    .where(and(eq(syllabusDocs.studentId, student.id), courseId ? eq(syllabusDocs.courseId, courseId) : undefined))
    .orderBy(desc(syllabusDocs.uploadedAt))
    .all()
    .map(({ uploadedAt, confirmedAt, courseDisplayName, ...d }) => ({
      ...d,
      courseCode: d.courseCode === null ? null : courseLabel({ code: d.courseCode, displayName: courseDisplayName }),
      when:
        d.status === "confirmed" && confirmedAt
          ? `Imported ${day.format(confirmedAt)}`
          : `Uploaded ${day.format(uploadedAt)}`,
    }));
}

/** All uploaded syllabi, for the Gradebook's Courses tab. */
export const getSyllabusList = () => listSyllabi();

/** One course's syllabi, newest first, for its page. */
export const getCourseSyllabi = (courseId: string) => listSyllabi(courseId);
