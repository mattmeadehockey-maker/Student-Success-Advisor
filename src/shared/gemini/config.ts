import "server-only";
import { db } from "@/shared/db/client";
import { serverEnv } from "@/shared/lib/env";
import { readGeminiKey } from "@/shared/integrations/gemini-store";
import { isSetupOwner } from "@/shared/integrations/owner";
import { getSecretKey } from "@/shared/secrets/key";
import { claimInstitutionAi, institutionAiFor } from "@/shared/institution/institution-ai";
import { markInstitutionKeyFailed } from "@/shared/institution/institution-ai";
import { notifyAiKeyFailed } from "@/shared/institution/notify";
import { onKeyRejected } from "./usage-scope";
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
  /** Why there is no key, in words for the student (an institution student whose key is missing, paused or ended). */
  blocked?: string;
} {
  const env = serverEnv();
  const m = { model: env.geminiModel, docModel: env.geminiDocModel, docFallbackModel: env.geminiDocFallbackModel };
  // A student covered by an institution uses the institution's key and nothing else: never their own, never the site's.
  const inst = institutionAiFor(db, studentId, getSecretKey());
  if (inst)
    return inst.state === "ready"
      ? { apiKey: inst.apiKey, ...m, source: "school" }
      : { ...m, source: "none", blocked: inst.message };
  const saved = readGeminiKey(db, studentId, getSecretKey());
  if (saved) return { apiKey: saved, ...m, source: "settings" };
  if (env.geminiApiKey && isSetupOwner(studentId)) return { apiKey: env.geminiApiKey, ...m, source: "env" };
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
    const inst = institutionAiFor(db, studentId, getSecretKey());
    return inst?.state === "ready"
      ? claimInstitutionAi(db, studentId, inst.monthlyCap, new Date(), inst.institutionName)
      : { ok: true };
  }
  if (source !== "hosted") return { ok: true };
  return claimHosted(db, studentId, kind, new Date(), serverEnv().hostedMonthlyCap);
}

/** Safe for the browser: whether a key is set and where it comes from, never the key. */
export function geminiStatus(studentId: string): {
  source: GeminiSource;
  keySet: boolean;
  model: string;
  blocked?: string;
} {
  const { apiKey, model, source, blocked } = resolveGemini(studentId);
  return { source, keySet: !!apiKey, model, blocked };
}

export function geminiConfigured(studentId: string): boolean {
  return !!resolveGemini(studentId).apiKey;
}

// When Google refuses an institution's key, stop using it at once and tell its Administrators (restructure plan 7.14).
onKeyRejected((studentId) => {
  const inst = institutionAiFor(db, studentId, getSecretKey());
  if (inst?.state !== "ready") return;
  markInstitutionKeyFailed(db, inst.institutionId);
  void notifyAiKeyFailed(inst.institutionId);
});
