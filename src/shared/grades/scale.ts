/**
 * Owns letters and targets: which letter a percent earns on a scale, the lowest percent for a letter, and what a
 * target ("B+" or Pass) means as a percent. The default cutoffs live in src/lib/config.ts.
 */

import type { GradeScaleEntry } from "./types";
import { DEFAULT_GRADE_SCALE, FALLBACK_PASSING_PERCENT } from "@/shared/config";

function sortedDesc(scale: readonly GradeScaleEntry[]): GradeScaleEntry[] {
  return [...scale].sort((a, b) => b.minPercent - a.minPercent);
}

/**
 * Letter for a percent. The percent is rounded to 2 decimals first so float
 * noise (92.99999999) doesn't drop a grade a letter. Returns null for a null
 * percent or a percent below every cutoff.
 */
export function letterFor(
  percent: number | null,
  scale: readonly GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
): string | null {
  if (percent === null || !Number.isFinite(percent)) return null;
  const rounded = Math.round(percent * 100) / 100;
  for (const entry of sortedDesc(scale)) {
    if (rounded >= entry.minPercent) return entry.letter;
  }
  return null;
}

/** Minimum percent for a letter, or null if the scale has no such letter. */
export function minPercentFor(letter: string, scale: readonly GradeScaleEntry[] = DEFAULT_GRADE_SCALE): number | null {
  const entry = scale.find((e) => e.letter === letter);
  return entry ? entry.minPercent : null;
}

/** The target for a pass/fail course (or one where only passing matters). Every other target is a letter. */
export const PASS_TARGET = "Pass";

export const isPassTarget = (target: string | null | undefined): boolean => target === PASS_TARGET;

/**
 * The percent that counts as passing: the student's (or syllabus's) own line when set, else the lowest
 * non-failing letter on the scale (D- = 60 by default), else 60.
 */
export function passingPercentFor(scale: readonly GradeScaleEntry[], override: number | null = null): number {
  if (override !== null && Number.isFinite(override)) return override;
  const passing = scale.filter((e) => e.minPercent > 0 && !/^f/i.test(e.letter)).map((e) => e.minPercent);
  return passing.length ? Math.min(...passing) : FALLBACK_PASSING_PERCENT;
}

/** The percent a target needs: a letter's cutoff on this course's scale, or the passing line for Pass. */
export function targetPercentFor(
  target: string,
  scale: readonly GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
  passingPercent: number | null = null,
): number {
  if (isPassTarget(target)) return passingPercentFor(scale, passingPercent);
  return minPercentFor(target, scale) ?? minPercentFor("A", scale) ?? 93;
}

/** True when `target` can be chosen for a course with this scale. */
export function isValidTarget(target: string, scale: readonly GradeScaleEntry[]): boolean {
  return isPassTarget(target) || scale.some((e) => e.letter === target);
}
