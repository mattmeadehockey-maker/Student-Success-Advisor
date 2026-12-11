/** Server wiring for transcript reading: the student's own Gemini key, read here and never passed around. */

import "server-only";
import { createGeminiClient } from "@/shared/gemini/client";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { resolveGemini } from "@/shared/gemini/config";
import { extractTranscript, TranscriptExtractionError, type TranscriptContext } from "./extract";

export async function runTranscriptExtraction(studentId: string, pdf: Uint8Array, ctx: TranscriptContext) {
  const { apiKey, docModel: model, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey)
    throw new TranscriptExtractionError(
      "Reading PDFs isn't switched on for your account yet. Add a free Google key in Settings → Advanced.",
    );
  const extraction = await withAiScope({ studentId, feature: "doc" }, () =>
    extractTranscript(pdf, ctx, {
      client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }),
      model,
    }),
  );
  return { extraction, model };
}
