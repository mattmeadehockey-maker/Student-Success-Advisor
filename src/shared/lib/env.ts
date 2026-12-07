/**
 * Server-side environment (.env.local). Only the app-wide model and, for the first account, the old
 * single-user keys are read here; each account's own keys live encrypted in the database (see
 * src/lib/claude and src/lib/canvas/config.ts). Secrets never leave the server.
 */

import "server-only";

function read(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

export function serverEnv() {
  return {
    anthropicApiKey: read("ANTHROPIC_API_KEY"),
    anthropicModel: read("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
    geminiApiKey: read("GEMINI_API_KEY"),
    geminiModel: read("GEMINI_MODEL") ?? "gemini-2.5-flash",
    canvasBaseUrl: read("CANVAS_BASE_URL"),
    canvasToken: read("CANVAS_TOKEN"),
    canvasIcsUrl: read("CANVAS_ICS_URL"),
  };
}
