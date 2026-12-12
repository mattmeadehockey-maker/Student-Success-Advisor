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
import { GRADES_IMAGE_SYSTEM, rowsToText, type ImageMime } from "./grades-image";

export class GradesImageError extends Error {}

const Schema = z.object({
  rows: z.array(
    z.object({
      name: z.string(),
      score: z.number().nullable(),
      outOf: z.number().nullable(),
      excused: z.boolean(),
    }),
  ),
});

export interface PictureRead {
  /** The rows as tab-separated text, ready for the paste reader. */
  text: string;
  rows: number;
  /** Rows the reader saw but that had no name or no points possible. */
  dropped: number;
}

export async function readGradesImage(studentId: string, image: Uint8Array, mime: ImageMime): Promise<PictureRead> {
  const { apiKey, docModel, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey) throw new GradesImageError("Reading pictures isn't switched on for your account yet.");
  const out = await withAiScope({ studentId, feature: "doc" }, () =>
    readJsonWithGemini({
      client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }),
      model: docModel,
      pdf: image,
      fileMime: mime,
      system: GRADES_IMAGE_SYSTEM,
      userText: "List every assignment row in this Grades page screenshot.",
      schema: Schema,
      maxOutputTokens: 16_000,
      what: "the picture",
      fail: (m) => new GradesImageError(m),
    }),
  );
  const { text, kept, dropped } = rowsToText(out.rows.slice(0, 300));
  return { text, rows: kept, dropped };
}
