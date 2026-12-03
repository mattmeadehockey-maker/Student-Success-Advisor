import type { GradeScaleEntry } from "./types";

/** Used when a syllabus doesn't give its own scale. */
export const DEFAULT_GRADE_SCALE: readonly GradeScaleEntry[] = [
  { letter: "A", minPercent: 93 },
  { letter: "A-", minPercent: 90 },
  { letter: "B+", minPercent: 87 },
  { letter: "B", minPercent: 83 },
  { letter: "B-", minPercent: 80 },
  { letter: "C+", minPercent: 77 },
  { letter: "C", minPercent: 73 },
  { letter: "C-", minPercent: 70 },
  { letter: "D+", minPercent: 67 },
  { letter: "D", minPercent: 63 },
  { letter: "D-", minPercent: 60 },
  { letter: "F", minPercent: 0 },
];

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

/** Passing line when neither the student nor the scale says otherwise. */
export const FALLBACK_PASSING_PERCENT = 60;

export const isPassTarget = (target: string): boolean => target === PASS_TARGET;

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
