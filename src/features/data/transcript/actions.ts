"use server";

/**
 * Transcript server actions: upload and read, start by hand, discard, and apply. Each checks that the student
 * owns the import. The PDF is read in memory and never saved; no action logs transcript contents.
 */

import { and, eq } from "drizzle-orm";
import { recordUse } from "@/shared/usage/usage";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/features/courses/actions";
import { claimAi, geminiConfigured } from "@/shared/gemini/config";
import { checkDisplayName } from "@/shared/lib/course-name";
import { getCurrentStudent } from "@/shared/data/courses";
import { getAppValues } from "@/features/data/data/transcript";
import { db } from "@/shared/db/client";
import { transcriptCourses, transcriptImports, type Student, type TranscriptImport } from "@/shared/db/schema";
import { studentScale } from "@/shared/data/gpa-store";
import { isPdf, MAX_PDF_BYTES } from "@/features/courses/syllabus/extract";
import { applyTranscriptDraft, transcriptAllowance } from "./apply";
import { checkTranscriptDraft, EMPTY_DRAFT, extractionToDraft, TranscriptDraftSchema } from "./draft";
import { TranscriptExtractionError } from "./extract";
import { crossCheckRow } from "./crosscheck";
import { linkTranscriptToApp } from "./match";
import { runTranscriptExtraction } from "./service";

async function requireStudent(): Promise<Student> {
  const student = await getCurrentStudent();
  if (!student) throw new Error("You're not signed in.");
  return student;
}

function ownedImport(studentId: string, importId: string): TranscriptImport | undefined {
  if (typeof importId !== "string" || importId.length > 64) return undefined;
  return db
    .select()
    .from(transcriptImports)
    .where(and(eq(transcriptImports.id, importId), eq(transcriptImports.studentId, studentId)))
    .get();
}

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

export async function uploadTranscript(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const made = await uploadTranscriptFile(formData);
  if (!made.ok) return made;
  redirect(`/transcript/${made.id}`);
}

/** Reads one transcript PDF and returns the import's id (the review is at /transcript/<id>); never redirects. */
export async function uploadTranscriptFile(
  formData: FormData,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const student = await requireStudent();
  if (!geminiConfigured(student.id))
    return {
      ok: false,
      message:
        "Reading PDFs isn't switched on for your account yet. Add a free Google key in Settings → Advanced, or enter the transcript by hand.",
    };
  const allowance = transcriptAllowance(db, student.id);
  if (!allowance.ok) return { ok: false, message: allowance.message };
  const claim = claimAi(student.id, "doc");
  if (!claim.ok) return { ok: false, message: claim.message };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF to upload." };
  if (file.size > MAX_PDF_BYTES) return { ok: false, message: "PDFs must be 10 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return { ok: false, message: "That file isn't a PDF." };

  const fileName = (file.name || "transcript.pdf").replace(/[\/]/g, "_").slice(0, 200);
  const row = db
    .insert(transcriptImports)
    .values({ studentId: student.id, fileName, status: "extracting" })
    .returning()
    .get();
  try {
    const { extraction, model } = await runTranscriptExtraction(student.id, bytes, { fileName });
    const draft = extractionToDraft(extraction);
    db.update(transcriptImports)
      .set({ status: "ready", model, rawExtractionJson: draft, program: draft.program, error: null })
      .where(eq(transcriptImports.id, row.id))
      .run();
  } catch (error) {
    // Only our own user-facing messages are stored; anything else is generic.
    const message =
      error instanceof TranscriptExtractionError
        ? error.message
        : "Reading the transcript failed unexpectedly. Try again.";
    db.update(transcriptImports)
      .set({ status: "failed", error: message })
      .where(eq(transcriptImports.id, row.id))
      .run();
  }
  return { ok: true, id: row.id };
}

/** For a student with no Gemini key (or a transcript Gemini couldn't read): an empty draft to fill in by hand. */
export async function startManualTranscript(): Promise<ActionResult> {
  const student = await requireStudent();
  const allowance = transcriptAllowance(db, student.id);
  if (!allowance.ok) return { ok: false, message: allowance.message };
  const row = db
    .insert(transcriptImports)
    .values({ studentId: student.id, fileName: "Entered by hand", status: "ready", rawExtractionJson: EMPTY_DRAFT })
    .returning()
    .get();
  redirect(`/transcript/${row.id}`);
}

export async function discardTranscript(importId: string): Promise<ActionResult> {
  const student = await requireStudent();
  const row = ownedImport(student.id, importId);
  if (!row) return { ok: false, message: "Transcript not found." };
  if (row.status === "applied") return { ok: false, message: "This transcript was already imported." };
  db.delete(transcriptImports).where(eq(transcriptImports.id, row.id)).run();
  redirect("/settings/uploads");
}

export interface ApplyResult extends ActionResult {
  errors?: string[];
}

export async function applyTranscript(importId: string, draftInput: unknown): Promise<ApplyResult> {
  const student = await requireStudent();
  const row = ownedImport(student.id, importId);
  if (!row) return { ok: false, message: "Transcript not found." };
  if (row.status !== "ready") return { ok: false, message: "This transcript isn't ready to import." };

  const parsed = TranscriptDraftSchema.safeParse(draftInput);
  if (!parsed.success)
    return { ok: false, message: "Some fields are invalid. Check the codes, grades and credits and try again." };
  const { errors } = checkTranscriptDraft(parsed.data, studentScale(db, student.id));
  if (errors.length) return { ok: false, message: "Fix the problems listed before importing.", errors };

  applyTranscriptDraft(db, { studentId: student.id, importId: row.id, draft: parsed.data });
  linkTranscriptToApp(db, student.id);
  recordUse(db, student.id, "transcript");
  refreshEverywhere();
  redirect("/settings/uploads?applied=1");
}

/** Gives a past course a display name (or clears it), the same way a current course gets one. */
export async function updateTranscriptCourseName(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("transcriptCourseId") ?? "");
  const owned = courseId
    ? db
        .select({ id: transcriptCourses.id })
        .from(transcriptCourses)
        .where(and(eq(transcriptCourses.id, courseId), eq(transcriptCourses.studentId, student.id)))
        .get()
    : undefined;
  if (!owned) return { ok: false, message: "Course not found." };

  const reset = formData.get("reset") !== null;
  const check = reset ? ({ ok: true, value: null } as const) : checkDisplayName(formData.get("displayName"));
  if (!check.ok) return { ok: false, message: check.message };
  db.update(transcriptCourses)
    .set({ displayName: check.value })
    .where(and(eq(transcriptCourses.id, courseId), eq(transcriptCourses.studentId, student.id)))
    .run();
  refreshEverywhere();
  return { ok: true, message: check.value ? "Saved" : "Using the official name" };
}

/**
 * The student's decision about one difference between a transcript row and its app course: keep the transcript's
 * value ("transcript"), keep the app's ("app", saved with the value it had), or take the decision back ("clear").
 * The app's value is read here from the grade engine, never taken from the browser.
 */
export async function resolveTranscriptMismatch(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const rowId = String(formData.get("transcriptCourseId") ?? "");
  const field = formData.get("field");
  const choice = formData.get("choice");
  if (field !== "grade" && field !== "credits") return { ok: false, message: "Choose grade or credits." };
  if (choice !== "transcript" && choice !== "app" && choice !== "clear")
    return { ok: false, message: "Choose a value to keep." };

  const row = rowId
    ? db
        .select()
        .from(transcriptCourses)
        .where(and(eq(transcriptCourses.id, rowId), eq(transcriptCourses.studentId, student.id)))
        .get()
    : undefined;
  if (!row) return { ok: false, message: "Course not found." };
  if (!row.matchedCourseId) return { ok: false, message: "This course isn't matched to a course in the app." };

  const app = (await getAppValues(student.id)).get(row.matchedCourseId);
  if (!app) return { ok: false, message: "The matching course is no longer in the app." };
  const found = crossCheckRow(row, app, studentScale(db, student.id))[field];
  if (!found) return { ok: false, message: "The transcript and the app agree, so there is nothing to decide." };

  const pick: "transcript" | "app" | "clear" = choice;
  const patch =
    field === "grade"
      ? pick === "clear"
        ? { gradeChoice: null, gradeOverride: null }
        : { gradeChoice: pick, gradeOverride: pick === "app" ? found.app : null }
      : pick === "clear"
        ? { creditsChoice: null, creditsOverride: null }
        : { creditsChoice: pick, creditsOverride: pick === "app" ? Number(found.app) : null };
  db.update(transcriptCourses)
    .set({ ...patch, decidedAt: pick === "clear" ? null : new Date() })
    .where(and(eq(transcriptCourses.id, row.id), eq(transcriptCourses.studentId, student.id)))
    .run();
  refreshEverywhere();
  return {
    ok: true,
    message:
      choice === "app"
        ? "Using the app's value"
        : choice === "transcript"
          ? "Keeping the transcript's value"
          : "Decision cleared",
  };
}
