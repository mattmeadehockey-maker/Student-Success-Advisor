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
  const { client, model, pdf, system, userText, schema, maxOutputTokens, what, action, timeoutMs, fail } = opts;

  let result;
  try {
    result = await client.generateJson({
      model,
      system,
      userText,
      pdf,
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
