"use server";

/**
 * Syllabus server actions: upload + extract, retry, discard, and confirm.
 * Each checks that the student owns the upload (and course), and validates
 * input. Extraction runs inside the upload request; the form shows progress.
 */

import { and, eq } from "drizzle-orm";
import { recordUse } from "@/shared/usage/usage";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { ymdInTz } from "@/shared/lib/dates";
import { db } from "@/shared/db/client";
import { courses, semesters, syllabusDocs, type Student, type SyllabusDoc } from "@/shared/db/schema";
import { applySyllabusDraft } from "./apply";
import { checkDraft } from "./draft";
import { shareSetup } from "./shared-setup";
import { SyllabusDraftSchema } from "./draft-schema";
import { isPdf, MAX_PDF_BYTES, SyllabusExtractionError } from "./extract";
import { uploadAllowance } from "./limits";
import { deleteUpload, readUpload, runExtraction, saveUpload } from "./service";
import { claimAi, geminiConfigured } from "@/shared/gemini/config";

async function requireStudent(): Promise<Student> {
  const student = await getCurrentStudent();
  if (!student) throw new Error("You're not signed in.");
  return student;
}

function ownedCourse(studentId: string, courseId: string) {
  return db
    .select({
      id: courses.id,
      code: courses.code,
      name: courses.name,
      term: courses.term,
      termStartDate: courses.termStartDate,
    })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
}

function ownedDoc(studentId: string, docId: string): SyllabusDoc | undefined {
  if (typeof docId !== "string" || docId.length > 64) return undefined;
  return db
    .select()
    .from(syllabusDocs)
    .where(and(eq(syllabusDocs.id, docId), eq(syllabusDocs.studentId, studentId)))
    .get();
}

/** Reads the stored PDF and records the result (ready or failed) on the doc. */
async function extractInto(doc: SyllabusDoc, student: Student): Promise<void> {
  db.update(syllabusDocs).set({ status: "extracting", error: null }).where(eq(syllabusDocs.id, doc.id)).run();
  const course = doc.courseId ? ownedCourse(student.id, doc.courseId) : undefined;
  try {
    const pdf = await readUpload(student.id, doc.filePath);
    const { extraction, model } = await runExtraction(student.id, pdf, {
      today: ymdInTz(new Date(), student.timezone),
      timezone: student.timezone,
      fileName: doc.originalName,
      course: course ?? null,
    });
    db.update(syllabusDocs)
      .set({ status: "ready", rawExtractionJson: extraction, model, error: null })
      .where(eq(syllabusDocs.id, doc.id))
      .run();
  } catch (error) {
    // Only our own user-facing messages are stored; anything else is generic.
    const message =
      error instanceof SyllabusExtractionError ? error.message : "Reading the syllabus failed unexpectedly. Try again.";
    db.update(syllabusDocs).set({ status: "failed", error: message }).where(eq(syllabusDocs.id, doc.id)).run();
  }
}

export async function uploadSyllabus(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  if (!geminiConfigured(student.id)) {
    return { ok: false, message: "Add your free Gemini API key in Settings → AI key first." };
  }

  const allowance = uploadAllowance(db, student.id);
  if (!allowance.ok) return { ok: false, message: allowance.message };
  const claim = claimAi(student.id, "doc");
  if (!claim.ok) return { ok: false, message: claim.message };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF to upload." };
  if (file.size > MAX_PDF_BYTES) return { ok: false, message: "PDFs must be 10 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return { ok: false, message: "That file isn't a PDF." };

  const courseField = formData.get("courseId");
  const courseId = typeof courseField === "string" && courseField ? courseField : null;
  if (courseId && !ownedCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  // A new course goes under the semester it was uploaded in (an existing course keeps its own).
  const semesterField = formData.get("semesterId");
  const semesterId = !courseId && typeof semesterField === "string" && semesterField ? semesterField : null;
  if (
    semesterId &&
    !db
      .select({ id: semesters.id })
      .from(semesters)
      .where(and(eq(semesters.id, semesterId), eq(semesters.studentId, student.id)))
      .get()
  )
    return { ok: false, message: "Semester not found." };

  const originalName = (file.name || "syllabus.pdf").replace(/[\\/]/g, "_").slice(0, 200);
  const docId = crypto.randomUUID();
  const filePath = await saveUpload(student.id, docId, bytes);
  const doc = db
    .insert(syllabusDocs)
    .values({ id: docId, studentId: student.id, courseId, semesterId, filePath, originalName, status: "extracting" })
    .returning()
    .get();

  recordUse(db, student.id, "syllabus");
  await extractInto(doc, student);
  redirect(`/syllabus/${docId}`);
}

export async function retryExtraction(docId: string): Promise<ActionResult> {
  const student = await requireStudent();
  const doc = ownedDoc(student.id, docId);
  if (!doc) return { ok: false, message: "Upload not found." };
  if (doc.status === "confirmed") return { ok: false, message: "This syllabus was already imported." };
  const claim = claimAi(student.id, "doc");
  if (!claim.ok) return { ok: false, message: claim.message };
  await extractInto(doc, student);
  refresh();
  return { ok: true, message: "Done" };
}

export async function discardSyllabus(docId: string): Promise<ActionResult> {
  const student = await requireStudent();
  const doc = ownedDoc(student.id, docId);
  if (!doc) return { ok: false, message: "Upload not found." };
  if (doc.status === "confirmed") return { ok: false, message: "This syllabus was already imported." };
  db.delete(syllabusDocs).where(eq(syllabusDocs.id, doc.id)).run();
  await deleteUpload(student.id, doc.filePath);
  redirect(doc.courseId ? `/courses/${doc.courseId}` : "/gradebook");
}

export interface ConfirmResult extends ActionResult {
  errors?: string[];
}

/** `share`: the student ticked "Let classmates start from this setup". Off unless it is exactly true. */
export async function confirmSyllabus(docId: string, draftInput: unknown, share?: unknown): Promise<ConfirmResult> {
  const student = await requireStudent();
  const doc = ownedDoc(student.id, docId);
  if (!doc) return { ok: false, message: "Upload not found." };
  if (doc.status !== "ready") return { ok: false, message: "This syllabus isn't ready to import." };

  const parsed = SyllabusDraftSchema.safeParse(draftInput);
  if (!parsed.success) return { ok: false, message: "Some fields are invalid. Reload the page and try again." };
  const draft = parsed.data;
  // The target course is fixed at upload time; the client can't switch it.
  if (draft.courseId !== doc.courseId) return { ok: false, message: "Course mismatch. Reload the page and try again." };
  if (draft.courseId && !ownedCourse(student.id, draft.courseId)) return { ok: false, message: "Course not found." };

  const { errors } = checkDraft(draft);
  if (errors.length) return { ok: false, message: "Fix the problems listed before importing.", errors };

  const result = applySyllabusDraft(db, {
    studentId: student.id,
    docId: doc.id,
    draft,
    timezone: student.timezone,
    semesterId: doc.semesterId,
  });
  recordUse(db, student.id, "syllabus");
  if (share === true) shareSetup(db, student.id, draft);
  redirect(`/courses/${result.courseId}`);
}
