import "server-only";
import { db } from "@/shared/db/client";
import { serverEnv } from "@/shared/lib/env";
import { readClaudeKey } from "@/shared/integrations/claude-store";
import { isSetupOwner } from "@/shared/integrations/owner";
import { getSecretKey } from "@/shared/secrets/key";

export type ClaudeSource = "settings" | "env" | "none";

/**
 * The Claude key to use for a student: the one they saved in Settings → Links & API connectors. The first account (the
 * person who set the app up) falls back to ANTHROPIC_API_KEY in `.env.local`; other accounts never use it,
 * so nobody's syllabi are read on someone else's bill. The model is one app-wide setting.
 */
export function resolveClaude(studentId: string): { apiKey?: string; model: string; source: ClaudeSource } {
  const env = serverEnv();
  const saved = readClaudeKey(db, studentId, getSecretKey());
  if (saved) return { apiKey: saved, model: env.anthropicModel, source: "settings" };
  if (env.anthropicApiKey && isSetupOwner(studentId))
    return { apiKey: env.anthropicApiKey, model: env.anthropicModel, source: "env" };
  return { model: env.anthropicModel, source: "none" };
}

/** Safe for the browser: whether a key is set and where it comes from, never the key. */
export function claudeStatus(studentId: string): { source: ClaudeSource; keySet: boolean; model: string } {
  const { apiKey, model, source } = resolveClaude(studentId);
  return { source, keySet: !!apiKey, model };
}

export function claudeConfigured(studentId: string): boolean {
  return !!resolveClaude(studentId).apiKey;
}
