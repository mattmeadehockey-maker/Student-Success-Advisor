/**
 * Server wiring for syllabus extraction: the API client (key from the
 * environment, never passed around) and upload storage under data/uploads.
 */

import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { serverEnv } from "@/lib/env";
import { extractSyllabus, SyllabusExtractionError, type ExtractionContext } from "./extract";

export function anthropicConfigured(): boolean {
  return !!serverEnv().anthropicApiKey;
}

export async function runExtraction(pdf: Uint8Array, ctx: ExtractionContext) {
  const env = serverEnv();
  if (!env.anthropicApiKey) {
    throw new SyllabusExtractionError(
      "Add ANTHROPIC_API_KEY to .env.local and restart the dev server to read syllabi.",
    );
  }
  const client = new Anthropic({ apiKey: env.anthropicApiKey, maxRetries: 2 });
  const extraction = await extractSyllabus(pdf, ctx, { client, model: env.anthropicModel });
  return { extraction, model: env.anthropicModel };
}

const UPLOAD_DIR = "data/uploads";

function absolute(relativePath: string): string {
  const root = path.resolve(/*turbopackIgnore: true*/ process.cwd());
  const file = path.resolve(root, relativePath);
  // Stored paths are always ours, but never read outside the uploads folder.
  if (!file.startsWith(path.resolve(root, UPLOAD_DIR) + path.sep)) throw new Error("Invalid upload path.");
  return file;
}

/** Saves the PDF and returns its project-relative path. */
export async function saveUpload(docId: string, bytes: Uint8Array): Promise<string> {
  const relativePath = `${UPLOAD_DIR}/${docId}.pdf`;
  const file = absolute(relativePath);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, bytes);
  return relativePath;
}

export async function readUpload(relativePath: string): Promise<Uint8Array> {
  return new Uint8Array(await fs.readFile(absolute(relativePath)));
}

export async function deleteUpload(relativePath: string): Promise<void> {
  await fs.rm(absolute(relativePath), { force: true });
}
