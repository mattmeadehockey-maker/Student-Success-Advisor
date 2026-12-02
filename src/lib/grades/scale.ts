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
export function minPercentFor(
  letter: string,
  scale: readonly GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
): number | null {
  const entry = scale.find((e) => e.letter === letter);
  return entry ? entry.minPercent : null;
}
