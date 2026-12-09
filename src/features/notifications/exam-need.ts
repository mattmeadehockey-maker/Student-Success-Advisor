/**
 * What a coming exam needs for the course to reach its goal (or hold its current letter when there is no goal).
 * No `server-only`, so tests can run it.
 */

import type { CourseBundle } from "@/shared/db/mappers";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { currentGrade, isPassTarget, targetPercentFor, type CourseGradeInput } from "@/shared/grades";
import { neededOnItem } from "@/shared/grades/needed";
import { goalState } from "@/shared/grades/goal";
import type { DueInput } from "./due";

export function examNeed(
  course: CourseBundle,
  input: CourseGradeInput,
  itemId: string,
): NonNullable<DueInput["deadlines"][number]["needed"]> | null {
  if (isPassTarget(course.targetGrade)) return null;
  const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
  const hasGoal = goalState(course.targetGrade, course.goalSetAt) !== "none";
  const label = hasGoal ? (course.targetGrade as string) : currentGrade(input).letter;
  if (!label) return null;
  const need = neededOnItem(input, itemId, targetPercentFor(label, scale, course.passingPercent));
  if (need.kind === "none") return null;
  if (need.kind === "safe") return { kind: "safe", percent: 0, label, goal: hasGoal };
  return { kind: need.kind, percent: need.percent, label, goal: hasGoal };
}
