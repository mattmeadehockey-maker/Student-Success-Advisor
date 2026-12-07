/**
 * Reads a PDF with Gemini into a zod-validated object. Shared by the syllabus and transcript readers, which
 * pass their own error class (`fail`) so messages stay safe to show and store.
 */

import type { z } from "zod";
import { describeGeminiError, toGeminiSchema, type GeminiClient } from "./client";

export async function readPdfWithGemini<S extends z.ZodType>(opts: {
  client: GeminiClient;
  model: string;
  pdf: Uint8Array;
  system: string;
  userText: string;
  schema: S;
  maxOutputTokens: number;
  /** "the syllabus" / "the transcript", for messages. */
  what: string;
  fail: (message: string) => Error;
}): Promise<z.infer<S>> {
  const { client, model, pdf, system, userText, schema, maxOutputTokens, what, fail } = opts;

  let result;
  try {
    result = await client.generateJson({
      model,
      system,
      userText,
      pdf,
      schema: toGeminiSchema(schema),
      maxOutputTokens,
    });
  } catch (error) {
    throw fail(describeGeminiError(error, what));
  }

  if (result.blocked || result.finishReason === "SAFETY" || result.finishReason === "PROHIBITED_CONTENT")
    throw fail("Gemini declined to read this document.");
  if (result.finishReason === "MAX_TOKENS") throw fail(`${cap(what)} was too long to read in one pass.`);
  if (!result.text) throw fail("Gemini's answer couldn't be read. Try again.");

  let json: unknown;
  try {
    json = JSON.parse(result.text);
  } catch {
    throw fail("Gemini's answer couldn't be read. Try again.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw fail("Gemini's answer didn't have the expected shape. Try again.");
  return parsed.data;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
