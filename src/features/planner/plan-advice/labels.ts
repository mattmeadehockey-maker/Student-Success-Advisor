/** Words for a recommendation card's date chip and source label. Pure, so they are tested. */

import { formatDay } from "@/shared/lib/dates";
import type { Candidate, PlanSource, RecipeType } from "./types";

export const SOURCE_LABEL: Record<PlanSource, string> = {
  "this-semester": "Based on this semester",
  "last-semester": "Based on last semester",
  syllabus: "From your syllabus",
  calendar: "From your calendar",
};

const START_TYPES: readonly RecipeType[] = ["start-early", "exam-prep", "front-load", "recurring-event"];

/** "Today", "Start Mon, Nov 2", "By Fri, Nov 6", "Due Wed, Nov 4"; null for advice with no date (the semester). */
export function chipLabel(c: Pick<Candidate, "type" | "timeFrame" | "targetDate">, today: string): string | null {
  if (!c.targetDate || c.timeFrame === "semester" || c.type === "focus-class") return null;
  if (c.targetDate <= today) return "Today";
  const day = formatDay(c.targetDate, { weekday: "short", month: "short", day: "numeric" });
  if (START_TYPES.includes(c.type)) return `Start ${day}`;
  if (c.type === "dropped-score") return `Due ${day}`;
  return `By ${day}`;
}

export type CardState = "open" | "in-tasks" | "done" | "not-useful";

/** What a card shows, from the student's mark and (when it became a task) whether that task is finished. */
export function cardState(
  mark: { status: "done" | "not-useful"; taskId: string | null; taskDone: boolean | null } | undefined,
): CardState {
  if (!mark) return "open";
  if (mark.status === "not-useful") return "not-useful";
  return mark.taskId && mark.taskDone === false ? "in-tasks" : "done";
}
