/**
 * Server wiring for syllabus extraction: the API client (the student's own Gemini key, read here and never
 * passed around) and upload storage lives in ./uploads.
 */

import "server-only";
import { resolveGemini } from "@/shared/gemini/config";
import { createGeminiClient } from "@/shared/gemini/client";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { extractSyllabus, SyllabusExtractionError, type ExtractionContext } from "./extract";

export async function runExtraction(studentId: string, pdf: Uint8Array, ctx: ExtractionContext) {
  const { apiKey, docModel: model, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey) {
    throw new SyllabusExtractionError(
      "Reading PDFs isn't switched on for your account yet. Add a free Google key in Settings → Advanced.",
    );
  }
  const extraction = await withAiScope({ studentId, feature: "doc" }, () =>
    extractSyllabus(pdf, ctx, {
      client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }),
      model,
    }),
  );
  return { extraction, model };
}

export { deleteUpload, readUpload, saveUpload } from "./uploads";
