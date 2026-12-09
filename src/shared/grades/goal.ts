/**
 * A course's goal. "Goal" always means the letter (or Pass) the student wants in that course. It is chosen, never
 * filled in for them: a new course has none until they pick one. Old courses carry a stored "A" nobody confirmed; that
 * is a "default" goal, still counted but labelled so, until the student answers the Set-your-goals prompt.
 */

export type GoalState = "chosen" | "default" | "none";

export function goalState(target: string | null | undefined, setAt: Date | number | null | undefined): GoalState {
  if (!target) return "none";
  return setAt ? "chosen" : "default";
}

/** What to show where a goal goes, e.g. "B+", "B+ (default goal)" or "no goal yet". */
export function goalText(target: string | null | undefined, setAt: Date | number | null | undefined): string {
  const s = goalState(target, setAt);
  return s === "none" ? "no goal yet" : s === "default" ? `${target} (default goal)` : (target as string);
}

/**
 * The letter goal-based figures (what a course needs, its pace) are measured against. With no goal that is the top
 * letter, only so those figures can still be worked out; screens say a goal is missing rather than showing it as the goal.
 */
export function workingTarget(target: string | null | undefined, topLetter = "A"): string {
  return target || topLetter;
}
