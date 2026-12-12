import "server-only";

/**
 * Reads a screenshot of the Grades page into the same tab-separated text a copy-and-paste gives, so one reader
 * (paste-grades.ts) and one preview serve both. Costs one document read against the student's allowance; the
 * student sees and checks every row before anything is saved.
 */

import { z } from "zod";
import { createGeminiClient } from "@/shared/gemini/client";
import { resolveGemini } from "@/shared/gemini/config";
import { readJsonWithGemini } from "@/shared/gemini/read-json";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { GRADES_IMAGE_SYSTEM, type ImageMime } from "./grades-image";

export class GradesImageError extends Error {}

const Schema = z.object({ text: z.string() });

export async function readGradesImage(studentId: string, image: Uint8Array, mime: ImageMime): Promise<string> {
  const { apiKey, docModel, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey) throw new GradesImageError("Reading pictures isn't switched on for your account yet.");
  const out = await withAiScope({ studentId, feature: "doc" }, () =>
    readJsonWithGemini({
      client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }),
      model: docModel,
      pdf: image,
      fileMime: mime,
      system: GRADES_IMAGE_SYSTEM,
      userText: "Copy the assignment rows from this Grades page.",
      schema: Schema,
      maxOutputTokens: 8_000,
      what: "the picture",
      fail: (m) => new GradesImageError(m),
    }),
  );
  return out.text.trim().slice(0, 50_000);
}
