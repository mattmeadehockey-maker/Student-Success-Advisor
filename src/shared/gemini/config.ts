import "server-only";
import { db } from "@/shared/db/client";
import { serverEnv } from "@/shared/lib/env";
import { readGeminiKey } from "@/shared/integrations/gemini-store";
import { isSetupOwner } from "@/shared/integrations/owner";
import { getSecretKey } from "@/shared/secrets/key";
import { claimInstitutionAi, institutionAiKeyFor } from "@/shared/institution/institution-ai";
import { claimHosted, type HostedAllowance, type HostedKind } from "./hosted";
import { siteKeyFrom, siteKeySource, type SiteKeySource } from "./site-key";

/** The site's own key (an admin's chosen key first, else HOSTED_GEMINI_API_KEY); see site-key.ts. */
export function siteKey(): string | null {
  return siteKeyFrom(db, getSecretKey(), serverEnv().hostedGeminiApiKey);
}

export function siteKeyOrigin(): SiteKeySource {
  return siteKeySource(db, serverEnv().hostedGeminiApiKey);
}

export type GeminiSource = "settings" | "env" | "school" | "hosted" | "none";

/**
 * The Gemini key to use for a student: the one they saved in Settings → AI key. The first account (the person
 * who set the app up) falls back to GEMINI_API_KEY in `.env.local`; other accounts never use it, so each
 * student's reading counts against their own free-tier quota.
 */
export function resolveGemini(studentId: string): {
  apiKey?: string;
  model: string;
  /** For reading PDFs (syllabi, transcripts). */
  docModel: string;
  docFallbackModel: string;
  source: GeminiSource;
} {
  const env = serverEnv();
  const m = { model: env.geminiModel, docModel: env.geminiDocModel, docFallbackModel: env.geminiDocFallbackModel };
  const saved = readGeminiKey(db, studentId, getSecretKey());
  if (saved) return { apiKey: saved, ...m, source: "settings" };
  if (env.geminiApiKey && isSetupOwner(studentId)) return { apiKey: env.geminiApiKey, ...m, source: "env" };
  // A student covered by a school with its own key uses that key, within the school's monthly allowance.
  const school = institutionAiKeyFor(db, studentId, getSecretKey());
  if (school) return { apiKey: school.apiKey, ...m, source: "school" };
  // Everyone else uses the app's own key, within the allowance (see hosted.ts), when one is set up.
  const site = siteKey();
  if (site) return { apiKey: site, ...m, source: "hosted" };
  return { ...m, source: "none" };
}

/**
 * Called once per AI request. An account on the app's own key spends from its allowance (and the site's monthly cap);
 * an account with its own key is never limited.
 */
export function claimAi(studentId: string, kind: HostedKind): HostedAllowance {
  const source = resolveGemini(studentId).source;
  if (source === "school") {
    const school = institutionAiKeyFor(db, studentId, getSecretKey());
    return school ? claimInstitutionAi(db, studentId, school.monthlyCap) : { ok: true };
  }
  if (source !== "hosted") return { ok: true };
  return claimHosted(db, studentId, kind, new Date(), serverEnv().hostedMonthlyCap);
}

/** Safe for the browser: whether a key is set and where it comes from, never the key. */
export function geminiStatus(studentId: string): { source: GeminiSource; keySet: boolean; model: string } {
  const { apiKey, model, source } = resolveGemini(studentId);
  return { source, keySet: !!apiKey, model };
}

export function geminiConfigured(studentId: string): boolean {
  return !!resolveGemini(studentId).apiKey;
}
