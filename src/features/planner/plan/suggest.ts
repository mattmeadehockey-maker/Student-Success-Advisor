/**
 * Asks Gemini to break big items into study sub-tasks. One request covers
 * several items. Gemini only proposes titles, lead days and minutes; the
 * schedule is decided by ./schedule.ts, and the output is cleaned by
 * normalizeSteps before it's stored.
 *
 * The client is passed in so tests can stub it. Errors come back as
 * SubtaskSuggestionError with a message safe to show (no keys, no raw output).
 */

import { z } from "zod";
import type { GeminiClient } from "@/shared/gemini/client";
import { readJsonWithGemini } from "@/shared/gemini/read-json";
import { normalizeSteps, STEP_LIMITS, type PlanStep } from "./subtasks";

export const SUGGEST_MAX_TOKENS = 8_000;
/** Items per request. */
export const SUGGEST_BATCH = 8;

export const SubtaskSuggestionSchema = z.object({
  items: z.array(
    z.object({
      ref: z.string().describe("The item's ref, exactly as given."),
      steps: z
        .array(
          z.object({
            title: z.string().describe("Short, specific imperative, under 60 characters."),
            daysBeforeDue: z.number().int().describe("Whole days before the due date to do this step."),
            minutes: z.number().int().describe("Estimated minutes for this step."),
          }),
        )
        .describe("2 to 4 steps, first to last."),
    }),
  ),
});
export type SubtaskSuggestion = z.infer<typeof SubtaskSuggestionSchema>;

export interface SuggestItem {
  /** Our id; never sent to the API. */
  assignmentId: string;
  course: string;
  title: string;
  category: string | null;
  /** e.g. "Thu, Dec 10". */
  dueLabel: string;
  daysUntilDue: number;
  pointsPossible: number;
  shareOfFinal: number;
  hours: number;
}

export class SubtaskSuggestionError extends Error {}

export const SYSTEM_PROMPT = `You help a college student plan study time. For each assignment or exam given, split the work into 2 to 4 concrete sub-tasks the student can do on separate days before it's due.

Rules:
- Make titles specific to the item and course (for an exam: "Work practice problems on the covered chapters", not "Study"). Under 60 characters, imperative mood. Don't repeat the item's name in the title.
- daysBeforeDue is whole days before the due date. The last step is usually 1 day before. Earlier steps go further back, but never more than the days available (daysUntilDue) and never more than ${STEP_LIMITS.maxDaysBefore}.
- Minutes across the steps should add up to roughly the item's estimated hours. Each step is between ${STEP_LIMITS.minMinutes} and ${STEP_LIMITS.maxMinutes} minutes.
- Don't add steps for turning the work in or for things outside studying (buying supplies, emailing the instructor).
- Return every item exactly once, using its ref.`;

export function buildUserText(items: SuggestItem[]): string {
  const lines = items.map(
    (it, i) =>
      `- ref: i${i + 1}\n  course: ${it.course}\n  item: ${it.title}${it.category ? ` (${it.category})` : ""}\n  due: ${it.dueLabel} (in ${it.daysUntilDue} day${it.daysUntilDue === 1 ? "" : "s"})\n  points: ${it.pointsPossible}, about ${it.shareOfFinal.toFixed(1)}% of the final grade\n  estimated work: ${it.hours} hours`,
  );
  return `Plan sub-tasks for these items:\n\n${lines.join("\n")}`;
}

/** Returns cleaned steps per assignment id; items Gemini skipped or garbled are left out. */
export async function suggestSubtasks(
  items: SuggestItem[],
  deps: { client: GeminiClient; model: string },
): Promise<Map<string, PlanStep[]>> {
  const out = new Map<string, PlanStep[]>();
  if (items.length === 0) return out;

  const suggestion = await readJsonWithGemini({
    client: deps.client,
    model: deps.model,
    system: SYSTEM_PROMPT,
    userText: buildUserText(items),
    schema: SubtaskSuggestionSchema,
    maxOutputTokens: SUGGEST_MAX_TOKENS,
    what: "the study steps",
    action: "Planning",
    timeoutMs: 2 * 60_000,
    fail: (message) => new SubtaskSuggestionError(message),
  });

  for (const s of suggestion.items) {
    const index = Number(/^i(\d+)$/.exec(s.ref.trim())?.[1]) - 1;
    const item = items[index];
    if (!item || out.has(item.assignmentId)) continue;
    const steps = normalizeSteps(s.steps);
    if (steps) out.set(item.assignmentId, steps);
  }
  return out;
}
