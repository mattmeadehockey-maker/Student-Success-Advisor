/**
 * Asks Claude to break big items into study sub-tasks. One request covers
 * several items. Claude only proposes titles, lead days and minutes; the
 * schedule is decided by ./schedule.ts, and the output is cleaned by
 * normalizeSteps before it's stored.
 *
 * The client is passed in so tests can stub it. Errors come back as
 * SubtaskSuggestionError with a message safe to show (no keys, no raw output).
 */

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { MessagesClient } from "@/features/courses/syllabus/extract";
import { describeApiError } from "@/features/courses/syllabus/extract";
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

function apiErrorMessage(error: unknown): string {
  if (error instanceof Anthropic.BadRequestError) return "Anthropic rejected the sub-task request.";
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "Planning sub-tasks timed out.";
  return describeApiError(error).replace("Reading the syllabus failed", "Planning sub-tasks failed");
}

/** Returns cleaned steps per assignment id; items Claude skipped or garbled are left out. */
export async function suggestSubtasks(
  items: SuggestItem[],
  deps: { client: MessagesClient; model: string },
): Promise<Map<string, PlanStep[]>> {
  const out = new Map<string, PlanStep[]>();
  if (items.length === 0) return out;

  let response;
  try {
    response = await deps.client.messages.parse(
      {
        model: deps.model,
        max_tokens: SUGGEST_MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserText(items) }],
        output_config: { format: zodOutputFormat(SubtaskSuggestionSchema) },
      },
      { timeout: 2 * 60_000 },
    );
  } catch (error) {
    throw new SubtaskSuggestionError(apiErrorMessage(error));
  }
  if (response.stop_reason === "refusal") throw new SubtaskSuggestionError("Claude declined to plan these items.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output) {
    throw new SubtaskSuggestionError("Claude's sub-task plan couldn't be read. Templates are used instead.");
  }

  for (const s of response.parsed_output.items) {
    const index = Number(/^i(\d+)$/.exec(s.ref.trim())?.[1]) - 1;
    const item = items[index];
    if (!item || out.has(item.assignmentId)) continue;
    const steps = normalizeSteps(s.steps);
    if (steps) out.set(item.assignmentId, steps);
  }
  return out;
}
