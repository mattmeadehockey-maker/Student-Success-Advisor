import "server-only";
import { db } from "@/shared/db/client";
import { serverEnv } from "@/shared/lib/env";
import { readGeminiKey } from "@/shared/integrations/gemini-store";
import { isSetupOwner } from "@/shared/integrations/owner";
import { getSecretKey } from "@/shared/secrets/key";

export type GeminiSource = "settings" | "env" | "none";

/**
 * The Gemini key to use for a student: the one they saved in Settings → Links & API connectors. The first account (the person
 * who set the app up) falls back to GEMINI_API_KEY in `.env.local`; other accounts never use it, so each
 * student's reading counts against their own free-tier quota.
 */
export function resolveGemini(studentId: string): { apiKey?: string; model: string; source: GeminiSource } {
  const env = serverEnv();
  const saved = readGeminiKey(db, studentId, getSecretKey());
  if (saved) return { apiKey: saved, model: env.geminiModel, source: "settings" };
  if (env.geminiApiKey && isSetupOwner(studentId))
    return { apiKey: env.geminiApiKey, model: env.geminiModel, source: "env" };
  return { model: env.geminiModel, source: "none" };
}

/** Safe for the browser: whether a key is set and where it comes from, never the key. */
export function geminiStatus(studentId: string): { source: GeminiSource; keySet: boolean; model: string } {
  const { apiKey, model, source } = resolveGemini(studentId);
  return { source, keySet: !!apiKey, model };
}

export function geminiConfigured(studentId: string): boolean {
  return !!resolveGemini(studentId).apiKey;
}
