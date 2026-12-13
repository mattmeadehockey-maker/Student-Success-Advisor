/** Server wiring for drafting a degree plan: the Gemini key (read here, never passed around) and the catalog search. */

import "server-only";
import { db } from "@/shared/db/client";
import { createGeminiClient } from "@/shared/gemini/client";
import { resolveGemini } from "@/shared/gemini/config";
import { withAiScope } from "@/shared/gemini/usage-scope";
import { search } from "@/shared/knowledge/store";
import type { DegreeProgress } from "../types";
import { openRequirements } from "./check";
import { draftDegreePlan, PlanDraftError } from "./draft";

const MAX_PASSAGES = 16;

/**
 * Library passages that describe the open requirements: a keyword search per open requirement and per requirement
 * group (a concentration's page names its courses), each passage once. No AI, so it costs nothing.
 */
export function catalogPassagesFor(studentId: string, progress: DegreeProgress): { title: string; text: string }[] {
  const queries = [
    ...openRequirements(progress).map((r) => r.name),
    ...new Set(progress.requirements.map((r) => r.group).filter((g): g is string => !!g)),
  ];
  const seen = new Set<string>();
  const out: { title: string; text: string }[] = [];
  for (const q of queries) {
    for (const hit of search(db, studentId, q, { kinds: ["library"], limit: 3 })) {
      if (seen.has(hit.id) || out.length >= MAX_PASSAGES) continue;
      seen.add(hit.id);
      out.push({ title: hit.title, text: hit.text });
    }
  }
  return out;
}

export async function runPlanDraft(
  studentId: string,
  input: { progress: DegreeProgress; terms: string[]; creditsPerTerm: number },
) {
  const { apiKey, docModel: model, docFallbackModel } = resolveGemini(studentId);
  if (!apiKey) throw new PlanDraftError("AI planning isn't switched on for your account yet.");
  const catalog = catalogPassagesFor(studentId, input.progress);
  const draft = await withAiScope({ studentId, feature: "plan" }, () =>
    draftDegreePlan(
      { ...input, catalog },
      { client: createGeminiClient(apiKey, { fallbackModel: docFallbackModel }), model },
    ),
  );
  return { draft, model, passages: catalog.length };
}
