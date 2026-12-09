/**
 * DB rows → grade engine input, plus the per-course summary every screen uses.
 * Pure: no DB access, so it's unit-testable.
 */

import {
  courseStanding,
  currentGrade,
  goalState,
  highestReachable,
  targetPercentFor,
  paceProjection,
  pathSummary,
  projectedFinal,
  realisticPlan,
  requiredAverage,
  workingTarget,
  type CourseGradeInput,
  type GoalState,
  type CourseStanding,
  type GradeResult,
  type GradeScaleEntry,
  type PaceResult,
  type PathSummary,
  type RequiredAverageResult,
} from "@/shared/grades";
import { cleanDisplayName } from "@/shared/lib/course-name";
import type { Assignment, Course, GradeRule, GradeScaleEntryRow, GradingCategory } from "./schema";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

/**
 * A course with its grading data. When it comes from `getCourseBundles`, `code` is the name to SHOW (the student's
 * display name if they set one, else the official code) and `officialCode` is always the official code. Never match
 * a course on `code`: use `id`. (`officialCode` is missing on bundles that did not come from a loader.)
 */
export interface CourseBundle extends Course {
  officialCode?: string;
  categories: GradingCategory[];
  scale: GradeScaleEntryRow[];
  assignments: Assignment[];
  gradeRules: GradeRule[];
  /** The student's own letter cutoffs, used when the course has none of its own (else the app default). */
  defaultScale?: GradeScaleEntry[];
}

export function scaleFor(
  rows: GradeScaleEntryRow[],
  fallback: readonly GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
): GradeScaleEntry[] {
  if (rows.length === 0) return [...fallback];
  return rows.map((r) => ({ letter: r.letter, minPercent: r.minPercent })).sort((a, b) => b.minPercent - a.minPercent);
}

/** Id prefix for the stand-in item of a weighted category that has weight but no work at all. */
export const EMPTY_CATEGORY_ITEM = "empty-category:";

/**
 * What the grade engine sees. A weighted category with weight but no work (the final exam
 * before it's in Canvas, participation) still has to be earned, so it stands in as one
 * ungraded 100-point item. Without it the engine would leave the category out, rescale the
 * rest, and call the grade "locked in" while 25% or 30% of it is still open.
 */
export function toGradeInput(course: CourseBundle): CourseGradeInput {
  const categories = [...course.categories]
    .sort((a, b) => a.position - b.position)
    .map((c) => ({ id: c.id, name: c.name, weight: c.weight, dropLowest: c.dropLowest }));
  const used = new Set(course.assignments.map((a) => a.categoryId));
  const standIns =
    course.gradingMode === "weighted"
      ? categories
          .filter((c) => c.weight > 0 && !used.has(c.id))
          .map((c) => ({
            id: `${EMPTY_CATEGORY_ITEM}${c.id}`,
            categoryId: c.id,
            pointsPossible: 100,
            score: null,
            status: "upcoming" as const,
            isExtraCredit: false,
            neverDrop: false,
          }))
      : [];
  return {
    mode: course.gradingMode,
    scale: scaleFor(course.scale, course.defaultScale),
    categories,
    items: [
      ...course.assignments.map((a) => ({
        id: a.id,
        categoryId: a.categoryId,
        pointsPossible: a.pointsPossible,
        score: a.score,
        status: a.status,
        isExtraCredit: a.isExtraCredit,
        neverDrop: a.neverDrop,
      })),
      ...standIns,
    ],
  };
}

export interface CourseSummary {
  id: string;
  /** The name to show: the display name if set, else the official code. */
  code: string;
  /** The official code, always. */
  officialCode: string;
  /** The student's own name for the course, or null. */
  displayName: string | null;
  name: string;
  color: string;
  /** Credits counted in GPA, or null when not set. */
  gradedCredits: number | null;
  gradingMode: Course["gradingMode"];
  /** The goal letter (or "Pass"), or null while the student has not chosen one. */
  targetGrade: string | null;
  /** Whether the goal was chosen, is an old unconfirmed default, or is missing. */
  goalState: GoalState;
  targetPercent: number;
  current: GradeResult;
  projected: GradeResult;
  required: RequiredAverageResult;
  /** Final grade if remaining work goes at the student's usual averages. */
  pace: PaceResult;
  /** The plain-language "where you stand and what it takes" for this course. */
  path: PathSummary;
  standing: CourseStanding;
  nextDeadline: { id: string; title: string; dueAt: Date } | null;
  unmodeledRuleCount: number;
  /** The highest letter still reachable (every remaining item at 100%), or null when nothing says. */
  bestLetter: string | null;
}

export function summarizeCourse(course: CourseBundle, now: Date = new Date()): CourseSummary {
  const input = toGradeInput(course);
  const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
  const target = workingTarget(course.targetGrade, scale[0]?.letter);
  const targetPercent = targetPercentFor(target, scale, course.passingPercent);
  const current = currentGrade(input);
  const required = requiredAverage(input, targetPercent);
  const pace = paceProjection(input);
  const path = pathSummary({
    currentPercent: current.percent,
    currentLetter: current.letter,
    targetLetter: target,
    required,
    pace,
    plan: realisticPlan(input, targetPercent),
    reachable: highestReachable(input),
  });

  const next = course.assignments
    .filter((a) => a.dueAt && a.dueAt.getTime() >= now.getTime() && a.status !== "excused")
    .sort((a, b) => a.dueAt!.getTime() - b.dueAt!.getTime())[0];

  return {
    id: course.id,
    code: course.code,
    officialCode: course.officialCode ?? course.code,
    displayName: cleanDisplayName(course.displayName),
    name: course.name,
    color: course.color,
    gradedCredits: course.gradedCredits,
    gradingMode: course.gradingMode,
    targetGrade: course.targetGrade,
    goalState: goalState(course.targetGrade, course.goalSetAt),
    targetPercent,
    current,
    projected: projectedFinal(input),
    required,
    pace,
    path,
    standing: courseStanding(current.percent, required),
    nextDeadline: next ? { id: next.id, title: next.title, dueAt: next.dueAt! } : null,
    unmodeledRuleCount: course.gradeRules.length,
    bestLetter: highestReachable(input).letter,
  };
}
