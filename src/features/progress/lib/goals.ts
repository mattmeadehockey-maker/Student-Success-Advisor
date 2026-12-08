/**
 * Progress → Goals: for each course, the average the remaining work has to hit to reach the goal grade, next to the
 * average the student usually scores. Pure; built on the grade engine and the what-if rows.
 */

import { currentGrade, requiredAverage, targetPercentFor } from "@/shared/grades";
import { buildWhatIf } from "@/features/courses/lib/what-if";
import type { StatsCourse } from "@/shared/stats/types";

export type GoalState = "safe" | "on-pace" | "stretch" | "out-of-reach" | "done" | "no-data";

export interface GoalRow {
  courseId: string;
  code: string;
  color: string;
  goalLabel: string;
  goalPercent: number;
  current: number | null;
  /** Average needed on all remaining work, or null when there is nothing left or nothing is needed. */
  needed: number | null;
  /** The student's usual score on that remaining work (weighted by what each item is worth), or null. */
  usual: number | null;
  state: GoalState;
  /** needed minus usual, in points: positive means a stretch. */
  gap: number | null;
}

export function goalRow(course: StatsCourse): GoalRow {
  const goalPercent = targetPercentFor(course.targetGrade, course.input.scale, course.passingPercent);
  const current = currentGrade(course.input).percent;
  const base = {
    courseId: course.id,
    code: course.code,
    color: course.color,
    goalLabel: course.targetGrade,
    goalPercent,
    current,
  };
  const required = requiredAverage(course.input, goalPercent);
  const model = buildWhatIf(course.input, current);

  const weighted = model.rows.filter((r) => r.usualPercent !== null && r.share > 0);
  const totalShare = weighted.reduce((s, r) => s + r.share, 0);
  const usual =
    totalShare > 0 ? weighted.reduce((s, r) => s + r.share * (r.usualPercent as number), 0) / totalShare : null;

  if (current === null) return { ...base, needed: null, usual, state: "no-data", gap: null };
  if (model.rows.length === 0)
    return {
      ...base,
      needed: null,
      usual: null,
      state: required.status === "locked" ? "done" : "out-of-reach",
      gap: null,
    };
  if (required.status === "locked") return { ...base, needed: 0, usual, state: "safe", gap: null };
  if (required.requiredPercent === null || required.status === "impossible")
    return { ...base, needed: required.requiredPercent, usual, state: "out-of-reach", gap: null };

  const needed = required.requiredPercent;
  const gap = usual === null ? null : needed - usual;
  return { ...base, needed, usual, state: gap !== null && gap <= 0 ? "on-pace" : "stretch", gap };
}

export const GOAL_STATE_LABEL: Record<GoalState, string> = {
  safe: "Goal is locked in",
  "on-pace": "On pace",
  stretch: "A stretch: you need more than usual",
  "out-of-reach": "Out of reach",
  done: "Finished",
  "no-data": "Not enough graded work yet",
};
