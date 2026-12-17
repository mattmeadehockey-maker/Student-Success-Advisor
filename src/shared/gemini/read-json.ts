/**
 * Asks Gemini for a zod-validated JSON object, with a PDF to read or without. Shared by the syllabus and transcript
 * readers and the planner, which pass their own error class (`fail`) so messages stay safe to show and store.
 */

import type { z } from "zod";
import { describeGeminiError, toGeminiSchema, type GeminiClient } from "./client";

export async function readJsonWithGemini<S extends z.ZodType>(opts: {
  client: GeminiClient;
  model: string;
  pdf?: Uint8Array;
  /** What `pdf` holds when it is not a PDF (a screenshot): "image/png", "image/jpeg" or "image/webp". */
  fileMime?: string;
  system: string;
  userText: string;
  schema: S;
  maxOutputTokens: number;
  /** "the syllabus" / "the plan steps", for messages. */
  what: string;
  /** The verb in failure messages ("Reading" a PDF, "Writing" plan text). */
  action?: string;
  /** Seconds-long requests (plan text) can use a shorter limit than a PDF read. */
  timeoutMs?: number;
  fail: (message: string) => Error;
}): Promise<z.infer<S>> {
  const { client, model, pdf, fileMime, system, userText, schema, maxOutputTokens, what, action, timeoutMs, fail } =
    opts;

  // An answer that can't be read or doesn't fit the schema is usually a one-off, so ask once more before giving up.
  for (let attempt = 1; ; attempt++) {
    let result;
    try {
      result = await client.generateJson({
        model,
        system,
        userText,
        pdf,
        fileMime,
        schema: toGeminiSchema(schema),
        maxOutputTokens,
        timeoutMs,
      });
    } catch (error) {
      throw fail(describeGeminiError(error, what, action));
    }

    if (result.blocked || result.finishReason === "SAFETY" || result.finishReason === "PROHIBITED_CONTENT")
      throw fail("Gemini declined this request.");
    if (result.finishReason === "MAX_TOKENS")
      throw fail(pdf ? `${cap(what)} was too long to read in one pass.` : "Gemini's reply was too long to use.");

    let parsed: ReturnType<S["safeParse"]> | null = null;
    if (result.text) {
      try {
        parsed = schema.safeParse(JSON.parse(result.text)) as ReturnType<S["safeParse"]>;
      } catch {
        parsed = null;
      }
    }
    if (parsed?.success) return parsed.data as z.infer<S>;
    if (attempt >= 2)
      throw fail(
        parsed
          ? "Gemini's answer didn't have the expected shape. Try again."
          : "Gemini's answer couldn't be read. Try again.",
      );
  }
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
