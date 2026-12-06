/** Server wiring for transcript reading: the student's own Claude key, read here and never passed around. */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { resolveClaude } from "@/shared/claude/config";
import { extractTranscript, TranscriptExtractionError, type TranscriptContext } from "./extract";

export async function runTranscriptExtraction(studentId: string, pdf: Uint8Array, ctx: TranscriptContext) {
  const { apiKey, model } = resolveClaude(studentId);
  if (!apiKey)
    throw new TranscriptExtractionError("Add your Claude API key in Settings → Syllabi to read a transcript.");
  const client = new Anthropic({ apiKey, maxRetries: 2 });
  const extraction = await extractTranscript(pdf, ctx, { client, model });
  return { extraction, model };
}
