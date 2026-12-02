/**
 * Priority score for an open item. The one place ranking is decided.
 *
 *   score = Σ weight_k × factor_k        (each factor 0–1, so score is 0–1)
 *
 * Factors:
 *   urgency     1 / (1 + days until due). Due today = 1, tomorrow = 0.5,
 *               in a week ≈ 0.13. Overdue = 1. No due date = 0.
 *   gradeWeight Share of the final grade, full at SCALES.weightFullAt %.
 *   targetGap   How far the course's current grade sits below target, full
 *               at SCALES.gapFullAt points. At or above target = 0.
 *               No grades yet = 0.5 (unknown, treat as moderate).
 *   effort      Estimated hours ÷ days left (incl. today), full at
 *               SCALES.effortFullAtHoursPerDay. Big items due soon rise.
 *
 * Tune by editing PRIORITY_WEIGHTS / PRIORITY_SCALES, or pass overrides.
 */

import { daysBetween, dueLabel, ymdInTz } from "@/lib/dates";

export const PRIORITY_WEIGHTS = {
  urgency: 0.4,
  gradeWeight: 0.3,
  targetGap: 0.2,
  effort: 0.1,
};

export const PRIORITY_SCALES = {
  /** Share of final grade (%) that counts as maximally important. */
  weightFullAt: 20,
  /** Points below target that count as maximally behind. */
  gapFullAt: 10,
  /** Hours of work per remaining day that counts as maximally heavy. */
  effortFullAtHoursPerDay: 3,
};

export type PriorityWeights = typeof PRIORITY_WEIGHTS;

export interface PriorityInput {
  dueAt: Date | null;
  /** 0–100. */
  shareOfFinal: number;
  currentPercent: number | null;
  targetPercent: number;
  estimatedHours: number | null;
}

export interface PriorityFactors {
  urgency: number;
  gradeWeight: number;
  targetGap: number;
  effort: number;
}

export interface PriorityResult {
  score: number;
  factors: PriorityFactors;
  /** Calendar days until due in the student's zone; negative if overdue; null if undated. */
  daysUntilDue: number | null;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export function priorityScore(
  input: PriorityInput,
  now: Date,
  timeZone: string,
  weights: PriorityWeights = PRIORITY_WEIGHTS,
): PriorityResult {
  const overdue = input.dueAt !== null && input.dueAt.getTime() < now.getTime();
  const daysUntilDue =
    input.dueAt === null ? null : daysBetween(ymdInTz(now, timeZone), ymdInTz(input.dueAt, timeZone));

  const urgency = daysUntilDue === null ? 0 : overdue ? 1 : 1 / (1 + Math.max(0, daysUntilDue));
  const gradeWeight = clamp01(input.shareOfFinal / PRIORITY_SCALES.weightFullAt);
  const targetGap =
    input.currentPercent === null
      ? 0.5
      : clamp01((input.targetPercent - input.currentPercent) / PRIORITY_SCALES.gapFullAt);
  const effort =
    input.estimatedHours === null || daysUntilDue === null
      ? 0
      : clamp01(input.estimatedHours / Math.max(1, daysUntilDue + 1) / PRIORITY_SCALES.effortFullAtHoursPerDay);

  const factors = { urgency, gradeWeight, targetGap, effort };
  const score =
    weights.urgency * urgency +
    weights.gradeWeight * gradeWeight +
    weights.targetGap * targetGap +
    weights.effort * effort;

  return { score, factors, daysUntilDue };
}

/** Human-readable reasons, e.g. ["Due Thu", "12% of final grade", "2.0 pts below target"]. */
export function priorityReasons(input: PriorityInput, now: Date, timeZone: string): string[] {
  const reasons: string[] = [];
  if (input.dueAt) reasons.push(dueLabel(input.dueAt, now, timeZone));

  if (input.shareOfFinal > 0) {
    reasons.push(
      input.shareOfFinal < 1 ? "<1% of final grade" : `${Math.round(input.shareOfFinal)}% of final grade`,
    );
  }

  if (input.currentPercent === null) {
    reasons.push("no grades yet");
  } else {
    const gap = input.targetPercent - input.currentPercent;
    if (gap > 0.05) reasons.push(`${gap.toFixed(1)} pts below target`);
    else if (gap < -0.05) reasons.push(`${(-gap).toFixed(1)} pts above target`);
    else reasons.push("right at target");
  }

  if (input.estimatedHours && input.estimatedHours >= 1) {
    reasons.push(`~${Number.isInteger(input.estimatedHours) ? input.estimatedHours : input.estimatedHours.toFixed(1)}h of work`);
  }
  return reasons;
}
