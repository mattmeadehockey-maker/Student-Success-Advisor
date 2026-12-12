"use server";

/**
 * The Files page's server actions: take any PDF, guess what it is (locally, free), send a syllabus or transcript to its
 * usual review, and keep everything else as that student's private, searchable document. Every action checks ownership.
 */

import crypto from "node:crypto";
import { refresh, revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { courses, studentFiles, syllabusDocs, type Student } from "@/shared/db/schema";
import { isPdf, MAX_PDF_BYTES } from "@/features/courses/syllabus/extract";
import { deleteUpload, readUpload, saveUpload } from "@/features/courses/syllabus/uploads";
import { uploadSetupSyllabus, type SetupSyllabusCard } from "@/features/courses/syllabus/actions";
import { uploadTranscriptFile } from "@/features/data/transcript/actions";
import { uploadDegreeReportFile } from "@/features/data/degree/actions";
import { claimAi, geminiConfigured } from "@/shared/gemini/config";
import { pdfText } from "@/shared/knowledge/pdf-text";
import { classifyText, type GuessedKind } from "./classify";
import { readScannedPdf, ScanReadError } from "./ocr";
import {
  addStudentFile,
  fileCounts,
  indexFileText,
  MAX_FILES,
  MAX_FILES_PER_DAY,
  ownedFile,
  removeStudentFile,
  type FileKind,
} from "./store";

async function requireStudent(): Promise<Student> {
  const student = await getCurrentStudent();
  if (!student) throw new Error("You're not signed in.");
  return student;
}

const KINDS = ["auto", "syllabus", "transcript", "progress", "policy", "handbook", "requirements", "other"] as const;
type Choice = (typeof KINDS)[number];

export type AddFileResult =
  | { ok: false; name: string; message: string }
  | { ok: true; name: string; kind: "syllabus"; card: SetupSyllabusCard; guessed: boolean }
  | { ok: true; name: string; kind: "transcript"; importId: string; guessed: boolean }
  | { ok: true; name: string; kind: "progress"; reportId: string; guessed: boolean }
  | { ok: true; name: string; kind: FileKind; fileId: string; status: "ready" | "needs_ocr"; guessed: boolean };

/** The setup wizard adds files with quiet=1: its own screen shows the result, and a refresh would redraw it. */
let quiet = false;
function touched() {
  if (quiet) return;
  revalidatePath("/files");
  refresh();
}

/** One PDF from the drop zone. The type is guessed from the text unless the student chose one. */
export async function addFile(formData: FormData): Promise<AddFileResult> {
  const student = await requireStudent();
  quiet = formData.get("quiet") === "1";
  const file = formData.get("file");
  const name =
    file instanceof File ? (file.name || "document.pdf").replace(/[\\/]/g, "_").slice(0, 200) : "document.pdf";
  const fail = (message: string): AddFileResult => ({ ok: false, name, message });

  if (!(file instanceof File) || file.size === 0) return fail("That file is empty.");
  if (file.size > MAX_PDF_BYTES) return fail("PDFs must be 10 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return fail("That isn't a PDF.");

  const asked = String(formData.get("kind") ?? "auto");
  const choice: Choice = (KINDS as readonly string[]).includes(asked) ? (asked as Choice) : "auto";
  const text = await pdfText(bytes);
  const guess: GuessedKind = choice === "auto" ? (text ? classifyText(text).kind : "other") : choice;
  const guessed = choice === "auto";

  if (guess === "syllabus") {
    const card = await uploadSetupSyllabus(formData);
    touched();
    if ("error" in card) return fail(card.error);
    return { ok: true, name, kind: "syllabus", card, guessed };
  }
  if (guess === "transcript") {
    const made = await uploadTranscriptFile(formData);
    touched();
    if (!made.ok) return fail(made.message);
    return { ok: true, name, kind: "transcript", importId: made.id, guessed };
  }
  if (guess === "progress") {
    const made = await uploadDegreeReportFile(formData);
    touched();
    if (!made.ok) return fail(made.message);
    return { ok: true, name, kind: "progress", reportId: made.id, guessed };
  }

  const counts = fileCounts(db, student.id);
  if (counts.stored >= MAX_FILES) return fail(`You have ${MAX_FILES} files already. Remove one to add another.`);
  if (counts.today >= MAX_FILES_PER_DAY) return fail("That's a lot of files for one day. Try again tomorrow.");
  const id = crypto.randomUUID();
  const filePath = await saveUpload(student.id, id, bytes);
  const row = addStudentFile(db, student.id, { id, filePath, originalName: name, kind: guess, text });
  touched();
  return {
    ok: true,
    name,
    kind: row.kind,
    fileId: id,
    status: row.status === "ready" ? "ready" : "needs_ocr",
    guessed,
  };
}

/** A scanned file (no text layer): read it with Gemini after the student agrees; counts as one document read. */
export async function readScannedFile(fileId: string): Promise<{ ok: boolean; message: string }> {
  const student = await requireStudent();
  const file = ownedFile(db, student.id, fileId);
  if (!file) return { ok: false, message: "File not found." };
  if (file.status === "ready") return { ok: true, message: "Already readable." };
  if (!geminiConfigured(student.id))
    return { ok: false, message: "Reading scanned files isn't switched on for your account yet." };
  const claim = claimAi(student.id, "doc");
  if (!claim.ok) return { ok: false, message: claim.message };
  try {
    const text = await readScannedPdf(student.id, await readUpload(student.id, file.filePath), file.originalName);
    if (text.length < 40) {
      db.update(studentFiles)
        .set({ status: "failed", error: "No readable words were found in this file." })
        .where(eq(studentFiles.id, file.id))
        .run();
      touched();
      return { ok: false, message: "No readable words were found in this file." };
    }
    db.update(studentFiles)
      .set({ status: "ready", error: null, textChars: text.length })
      .where(eq(studentFiles.id, file.id))
      .run();
    indexFileText(db, student.id, file, text);
    touched();
    return { ok: true, message: "Read." };
  } catch (e) {
    const message = e instanceof ScanReadError ? e.message : "Reading this file failed. Try again.";
    db.update(studentFiles).set({ status: "needs_ocr", error: message }).where(eq(studentFiles.id, file.id)).run();
    touched();
    return { ok: false, message };
  }
}

/** Files a read syllabus under one of the student's classes, or back to "a new class" (null); the review follows it. */
export async function setSyllabusCourse(
  docId: string,
  courseId: string | null,
): Promise<{ ok: boolean; message: string }> {
  const student = await requireStudent();
  if (typeof docId !== "string" || docId.length > 64) return { ok: false, message: "Syllabus not found." };
  const doc = db
    .select()
    .from(syllabusDocs)
    .where(and(eq(syllabusDocs.id, docId), eq(syllabusDocs.studentId, student.id)))
    .get();
  if (!doc || doc.status !== "ready") return { ok: false, message: "That syllabus can't be changed now." };
  if (courseId !== null) {
    if (typeof courseId !== "string" || courseId.length > 64) return { ok: false, message: "Class not found." };
    const own = db
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
      .get();
    if (!own) return { ok: false, message: "Class not found." };
  }
  db.update(syllabusDocs).set({ courseId }).where(eq(syllabusDocs.id, docId)).run();
  touched();
  return { ok: true, message: "Filed." };
}

export async function setFileKind(fileId: string, kind: string): Promise<{ ok: boolean }> {
  const student = await requireStudent();
  if (!["policy", "handbook", "requirements", "other"].includes(kind)) return { ok: false };
  if (!ownedFile(db, student.id, fileId)) return { ok: false };
  db.update(studentFiles)
    .set({ kind: kind as FileKind })
    .where(eq(studentFiles.id, fileId))
    .run();
  touched();
  return { ok: true };
}

export async function setFileShareable(fileId: string, shareable: boolean): Promise<{ ok: boolean }> {
  const student = await requireStudent();
  if (!ownedFile(db, student.id, fileId)) return { ok: false };
  db.update(studentFiles).set({ shareable }).where(eq(studentFiles.id, fileId)).run();
  touched();
  return { ok: true };
}

export async function deleteFile(fileId: string): Promise<{ ok: boolean }> {
  const student = await requireStudent();
  const gone = removeStudentFile(db, student.id, fileId);
  if (!gone) return { ok: false };
  await deleteUpload(student.id, gone.filePath);
  touched();
  return { ok: true };
}
