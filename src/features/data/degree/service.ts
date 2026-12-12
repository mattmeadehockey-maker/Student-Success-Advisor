/** Server wiring for degree progress reading: the student's Gemini key, read here and never passed around. */

import "server-only";
import { createGeminiClient } from "@/shared/gemini/client";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { resolveGemini } from "@/shared/gemini/config";
import { DegreeExtractionError, extractDegreeProgress } from "./extract";

export async function runDegreeExtraction(studentId: string, pdf: Uint8Array) {
  const { apiKey, docModel: model, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey)
    throw new DegreeExtractionError(
      "Reading PDFs isn't switched on for your account yet. Add a free Google key in Settings → Advanced.",
    );
  const progress = await withAiScope({ studentId, feature: "doc" }, () =>
    extractDegreeProgress(pdf, { client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }), model }),
  );
  return { progress, model };
}
