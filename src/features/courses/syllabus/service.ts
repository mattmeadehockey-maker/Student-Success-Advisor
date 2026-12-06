/**
 * Server wiring for syllabus extraction: the API client (the student's own key, read here and never
 * passed around) and upload storage lives in ./uploads.
 */

import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { claudeConfigured, resolveClaude } from "@/shared/claude/config";
import { extractSyllabus, SyllabusExtractionError, type ExtractionContext } from "./extract";

/** Whether this student has a Claude key to read syllabi with. */
export function anthropicConfigured(studentId: string): boolean {
  return claudeConfigured(studentId);
}

export async function runExtraction(studentId: string, pdf: Uint8Array, ctx: ExtractionContext) {
  const { apiKey, model } = resolveClaude(studentId);
  if (!apiKey) {
    throw new SyllabusExtractionError("Add your Claude API key in Settings → Syllabi to read syllabi.");
  }
  const client = new Anthropic({ apiKey, maxRetries: 2 });
  const extraction = await extractSyllabus(pdf, ctx, { client, model });
  return { extraction, model };
}

export { deleteUpload, readUpload, saveUpload } from "./uploads";
