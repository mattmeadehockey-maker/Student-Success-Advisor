/**
 * DB rows → grade engine input, plus the per-course summary every screen uses.
 * Pure: no DB access, so it's unit-testable.
 */

import {
  courseStanding,
  currentGrade,
  DEFAULT_GRADE_SCALE,
  highestReachable,
  minPercentFor,
  paceProjection,
  pathSummary,
  projectedFinal,
  realisticPlan,
  requiredAverage,
  type CourseGradeInput,
  type CourseStanding,
  type GradeResult,
  type GradeScaleEntry,
  type PaceResult,
  type PathSummary,
  type RequiredAverageResult,
} from "@/lib/grades";
import type { Assignment, Course, GradeRule, GradeScaleEntryRow, GradingCategory } from "./schema";

export interface CourseBundle extends Course {
  categories: GradingCategory[];
  scale: GradeScaleEntryRow[];
  assignments: Assignment[];
  gradeRules: GradeRule[];
}

export function scaleFor(rows: GradeScaleEntryRow[]): GradeScaleEntry[] {
  if (rows.length === 0) return [...DEFAULT_GRADE_SCALE];
  return rows.map((r) => ({ letter: r.letter, minPercent: r.minPercent })).sort((a, b) => b.minPercent - a.minPercent);
}

export function toGradeInput(course: CourseBundle): CourseGradeInput {
  return {
    mode: course.gradingMode,
    scale: scaleFor(course.scale),
    categories: [...course.categories]
      .sort((a, b) => a.position - b.position)
      .map((c) => ({ id: c.id, name: c.name, weight: c.weight, dropLowest: c.dropLowest })),
    items: course.assignments.map((a) => ({
      id: a.id,
      categoryId: a.categoryId,
      pointsPossible: a.pointsPossible,
      score: a.score,
      status: a.status,
      isExtraCredit: a.isExtraCredit,
      neverDrop: a.neverDrop,
    })),
  };
}

export interface CourseSummary {
  id: string;
  code: string;
  name: string;
  color: string;
  gradingMode: Course["gradingMode"];
  targetGrade: string;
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
}

export function summarizeCourse(course: CourseBundle, now: Date = new Date()): CourseSummary {
  const input = toGradeInput(course);
  const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
  const targetPercent = minPercentFor(course.targetGrade, scale) ?? 93;
  const current = currentGrade(input);
  const required = requiredAverage(input, targetPercent);
  const pace = paceProjection(input);
  const path = pathSummary({
    currentPercent: current.percent,
    currentLetter: current.letter,
    targetLetter: course.targetGrade,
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
    name: course.name,
    color: course.color,
    gradingMode: course.gradingMode,
    targetGrade: course.targetGrade,
    targetPercent,
    current,
    projected: projectedFinal(input),
    required,
    pace,
    path,
    standing: courseStanding(current.percent, required),
    nextDeadline: next ? { id: next.id, title: next.title, dueAt: next.dueAt! } : null,
    unmodeledRuleCount: course.gradeRules.length,
  };
}
