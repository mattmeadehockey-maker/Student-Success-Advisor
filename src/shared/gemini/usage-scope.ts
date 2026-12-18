/**
 * Which student and feature the Gemini calls being made right now are for, so the cost meter can file each call's
 * tokens (see cost.ts). Carried through async code with AsyncLocalStorage, so the Gemini client itself never needs to
 * be told; a call made outside any scope is filed under the site as "other".
 */

import { AsyncLocalStorage } from "node:async_hooks";

/** What the tokens were spent on; shown on the Admin page's AI cost card. */
export const AI_FEATURES = [
  "chat",
  "chat-tools",
  "chat-rewrite",
  "chat-rerank",
  "doc",
  "embed",
  "library",
  "plan",
  "brief",
  "advisor",
  "other",
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  chat: "Advisor answers",
  "chat-tools": "Advisor calculations",
  "chat-rewrite": "Advisor search rewrite",
  "chat-rerank": "Advisor search ranking",
  doc: "Reading PDFs",
  embed: "Search embeddings",
  library: "School pages",
  plan: "Degree plans",
  brief: "Advisor briefs",
  advisor: "Advisors asking about students",
  other: "Other",
};

export interface AiScope {
  studentId: string | null;
  feature: AiFeature;
}

// One store for the whole server (on globalThis): start-up code is bundled apart from routes, and both must see the same
// scope, or the cost meter files every call under nobody.
const g = globalThis as unknown as { __aiScope?: AsyncLocalStorage<AiScope> };
const storage = (g.__aiScope ??= new AsyncLocalStorage<AiScope>());

/** Runs fn with every Gemini call inside it filed under this student and feature. */
export function withAiScope<T>(scope: AiScope, fn: () => T): T {
  return storage.run(scope, fn);
}

/**
 * Files the rest of the current request under this scope. For route handlers whose student is only known part-way
 * through (the chat); elsewhere prefer withAiScope.
 */
export function enterAiScope(scope: AiScope): void {
  storage.enterWith(scope);
}

const k = globalThis as unknown as { __keyRejected?: (studentId: string) => void };

/** Registers what happens when Google refuses a key (401 or 403) during a student's request. One handler for the server. */
export function onKeyRejected(handler: (studentId: string) => void): void {
  k.__keyRejected = handler;
}

/** Called by the Gemini client when Google refuses the key; does nothing outside a student's request. */
export function keyWasRejected(): void {
  const id = storage.getStore()?.studentId;
  if (id) k.__keyRejected?.(id);
}

/** The scope a call is being made in; the feature can be narrowed for one step (the chat's tool pass). */
export function currentAiScope(): AiScope {
  return storage.getStore() ?? { studentId: null, feature: "other" };
}
