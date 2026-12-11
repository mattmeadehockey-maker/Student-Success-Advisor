/**
 * Server-side environment (.env.local). Only the app-wide model and, for the first account, the old
 * single-user keys are read here; each account's own keys live encrypted in the database (see
 * src/shared/gemini/config.ts and src/shared/integrations). Secrets never leave the server.
 */

import "server-only";

function read(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

export function serverEnv() {
  return {
    geminiApiKey: read("GEMINI_API_KEY"),
    hostedGeminiApiKey: read("HOSTED_GEMINI_API_KEY"),
    hostedMonthlyCap: Number(read("HOSTED_GEMINI_MONTHLY_CAP")) || undefined,
    geminiModel: read("GEMINI_MODEL") ?? "gemini-3.5-flash-lite",
    /** For reading syllabi and transcripts, which need a stronger model than chat and plan wording. */
    geminiDocModel: read("GEMINI_DOC_MODEL") ?? "gemini-3.6-flash",
    geminiDocFallbackModel: read("GEMINI_DOC_FALLBACK_MODEL") ?? "gemini-2.5-flash",
    /** Turns passages and questions into vectors for searching by meaning. */
    geminiEmbedModel: read("GEMINI_EMBED_MODEL") ?? "gemini-embedding-001",
    canvasBaseUrl: read("CANVAS_BASE_URL"),
    canvasToken: read("CANVAS_TOKEN"),
    canvasIcsUrl: read("CANVAS_ICS_URL"),
  };
}
