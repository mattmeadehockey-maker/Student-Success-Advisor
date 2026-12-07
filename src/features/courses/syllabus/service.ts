/**
 * Server wiring for syllabus extraction: the API client (the student's own Gemini key, read here and never
 * passed around) and upload storage lives in ./uploads.
 */

import "server-only";
import { geminiConfigured, resolveGemini } from "@/shared/gemini/config";
import { createGeminiClient } from "@/shared/gemini/client";
import { extractSyllabus, SyllabusExtractionError, type ExtractionContext } from "./extract";

/** Whether this student has a Gemini key to read syllabi with. (Name kept for existing callers.) */
export function anthropicConfigured(studentId: string): boolean {
  return geminiConfigured(studentId);
}

export async function runExtraction(studentId: string, pdf: Uint8Array, ctx: ExtractionContext) {
  const { apiKey, model } = resolveGemini(studentId);
  if (!apiKey) {
    throw new SyllabusExtractionError(
      "Add your free Gemini API key in Settings → Links & API connectors to read syllabi.",
    );
  }
  const extraction = await extractSyllabus(pdf, ctx, { client: createGeminiClient(apiKey), model });
  return { extraction, model };
}

export { deleteUpload, readUpload, saveUpload } from "./uploads";
