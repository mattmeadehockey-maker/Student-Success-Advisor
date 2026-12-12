"use server";

/**
 * Degree progress server actions: read an uploaded progress report, and remove one. Each checks the student; the PDF
 * is read in memory and never saved, and no action logs what the report says.
 */

import { refresh, revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { claimAi, geminiConfigured } from "@/shared/gemini/config";
import { recordUse } from "@/shared/usage/usage";
import { isPdf, MAX_PDF_BYTES } from "@/features/courses/syllabus/extract";
import { DegreeExtractionError } from "./extract";
import { runDegreeExtraction } from "./service";
import { degreeAllowance, deleteDegreeReport, failDegreeReport, finishDegreeReport, startDegreeReport } from "./store";

export type DegreeUploadResult = { ok: true; id: string } | { ok: false; message: string };

/** Reads one progress report PDF. The result shows on the Gradebook's Degree tab; never redirects. */
export async function uploadDegreeReportFile(formData: FormData): Promise<DegreeUploadResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  if (!geminiConfigured(student.id))
    return {
      ok: false,
      message: "Reading PDFs isn't switched on for your account yet. Add a free Google key in Settings → Advanced.",
    };
  const allowance = degreeAllowance(db, student.id);
  if (!allowance.ok) return allowance;
  const claim = claimAi(student.id, "doc");
  if (!claim.ok) return { ok: false, message: claim.message };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a PDF to upload." };
  if (file.size > MAX_PDF_BYTES) return { ok: false, message: "PDFs must be 10 MB or smaller." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) return { ok: false, message: "That file isn't a PDF." };

  const fileName = (file.name || "academic-progress.pdf").replace(/[\\/]/g, "_").slice(0, 200);
  const row = startDegreeReport(db, student.id, fileName);
  try {
    const { progress, model } = await runDegreeExtraction(student.id, bytes);
    if (progress.requirements.length === 0) {
      failDegreeReport(db, student.id, row.id, "No requirements were found in this file. Is it your progress report?");
    } else {
      finishDegreeReport(db, student.id, row.id, progress, model);
      recordUse(db, student.id, "degree");
    }
  } catch (error) {
    // Only our own user-facing messages are stored; anything else is generic.
    const message =
      error instanceof DegreeExtractionError ? error.message : "Reading the progress report failed. Try again.";
    failDegreeReport(db, student.id, row.id, message);
  }
  revalidatePath("/gradebook");
  return { ok: true, id: row.id };
}

export async function removeDegreeReport(id: string): Promise<{ ok: boolean }> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false };
  const ok = deleteDegreeReport(db, student.id, id);
  if (ok) {
    revalidatePath("/files");
    revalidatePath("/gradebook");
    refresh();
  }
  return { ok };
}
