/**
 * Server wiring for the plan engine: replanning for the current student and
 * Gemini sub-task suggestions (the student's own API key, one run at a time per
 * student, paused for a while after a failure). Without a key, templates are used.
 */

import "server-only";
import { db } from "@/shared/db/client";
import { createGeminiClient } from "@/shared/gemini/client";
import { resolveGemini } from "@/shared/gemini/config";
import { refineWithGemini } from "./refine";
import { replan, type ReplanResult } from "./replan";
import { SubtaskSuggestionError } from "./suggest";

/** After a failed request, wait this long before asking Gemini again. */
const RETRY_MS = 15 * 60 * 1000;

interface SuggestState {
  running: Promise<number> | null;
  lastFailureAt: number | null;
  lastError: string | null;
}
const g = globalThis as unknown as { __subtaskStates?: Map<string, SuggestState> };
const states = (g.__subtaskStates ??= new Map<string, SuggestState>());
function stateFor(studentId: string): SuggestState {
  let s = states.get(studentId);
  if (!s) states.set(studentId, (s = { running: null, lastFailureAt: null, lastError: null }));
  return s;
}

export function replanFor(studentId: string, now: Date = new Date()): ReplanResult {
  return replan(db, studentId, now);
}

export interface SuggestionStatus {
  source: "gemini" | "templates";
  model: string | null;
  lastError: string | null;
}

/** Safe to show: no key, only whether one is set. */
export function suggestionStatus(studentId: string): SuggestionStatus {
  const gemini = resolveGemini(studentId);
  return gemini.apiKey
    ? { source: "gemini", model: gemini.model, lastError: stateFor(studentId).lastError }
    : { source: "templates", model: null, lastError: null };
}

/** Asks Gemini for sub-tasks on big items that don't have them yet. Returns how many items got steps. */
export function suggestSubtasksIfNeeded(studentId: string): Promise<number> {
  const gemini = resolveGemini(studentId);
  if (!gemini.apiKey) return Promise.resolve(0);
  const state = stateFor(studentId);
  if (state.running) return state.running;
  if (state.lastFailureAt && Date.now() - state.lastFailureAt < RETRY_MS) return Promise.resolve(0);

  const client = createGeminiClient(gemini.apiKey);
  state.running = refineWithGemini(db, studentId, { client, model: gemini.model })
    .then((r) => {
      state.lastError = null;
      state.lastFailureAt = null;
      return r.stored;
    })
    .catch((e: unknown) => {
      state.lastFailureAt = Date.now();
      state.lastError = e instanceof SubtaskSuggestionError ? e.message : "Planning sub-tasks failed unexpectedly.";
      return 0;
    })
    .finally(() => {
      state.running = null;
    });
  return state.running;
}
