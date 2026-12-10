/** Server wiring for transcript reading: the student's own Gemini key, read here and never passed around. */

import "server-only";
import { createGeminiClient } from "@/shared/gemini/client";
import { resolveGemini } from "@/shared/gemini/config";
import { extractTranscript, TranscriptExtractionError, type TranscriptContext } from "./extract";

export async function runTranscriptExtraction(studentId: string, pdf: Uint8Array, ctx: TranscriptContext) {
  const { apiKey, docModel: model, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey)
    throw new TranscriptExtractionError("Add your free Gemini API key in Settings → AI key to read a transcript.");
  const extraction = await extractTranscript(pdf, ctx, {
    client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }),
    model,
  });
  return { extraction, model };
}
