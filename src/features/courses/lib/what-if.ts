/**
 * Per-assignment what-if for a course. Pure: builds on the grade engine so drops, extra credit and weights all agree
 * with the real grade. Percent values are 0–100.
 */

import { computeGrade, isRegular, itemShareOfFinal, remainingItems } from "@/shared/grades";
import type { CourseGradeInput, GradeItem, ScoreOverrides } from "@/shared/grades";
import { kindOfWork, type WorkKind } from "@/shared/stats/kind-of-work";

/** Fewest graded items of one kind before its average counts as "usual". */
export const MIN_USUAL_SAMPLES = 2;

export interface WhatIfRow {
  id: string;
  categoryName: string;
  kind: WorkKind;
  pointsPossible: number;
  /** Share of the final grade this item is worth (0–100). */
  share: number;
  /** The student's usual score on this kind of work, or null when there is nothing to base it on. */
  usualPercent: number | null;
  /** Where `usualPercent` comes from. */
  usualSource: "kind" | "course" | "none";
}

export interface WhatIfModel {
  /** Final grade if every remaining item scored 0 (the points already locked in). */
  earnedPercent: number;
  /** Share of the final grade still open (0–100). */
  remainingShare: number;
  rows: WhatIfRow[];
}

/** Percent scored on one graded, regular item, or null if it has no score. */
function percentOf(item: GradeItem): number | null {
  if (item.status === "excused" || item.score === null || item.score === undefined) return null;
  if (!isRegular(item) || item.pointsPossible <= 0) return null;
  return (item.score / item.pointsPossible) * 100;
}

export function buildWhatIf(input: CourseGradeInput, currentPercent: number | null): WhatIfModel {
  const kindByCategory = new Map(input.categories.map((c) => [c.id, kindOfWork(c.name)]));
  const nameByCategory = new Map(input.categories.map((c) => [c.id, c.name]));
  const kindOf = (item: GradeItem): WorkKind =>
    item.categoryId ? (kindByCategory.get(item.categoryId) ?? "other") : "other";

  const samples = new Map<WorkKind, number[]>();
  for (const item of input.items) {
    const pct = percentOf(item);
    if (pct === null) continue;
    const kind = kindOf(item);
    samples.set(kind, [...(samples.get(kind) ?? []), pct]);
  }

  const rows: WhatIfRow[] = remainingItems(input).map((item) => {
    const kind = kindOf(item);
    const list = samples.get(kind) ?? [];
    let usualPercent: number | null = null;
    let usualSource: WhatIfRow["usualSource"] = "none";
    if (list.length >= MIN_USUAL_SAMPLES) {
      usualPercent = list.reduce((s, v) => s + v, 0) / list.length;
      usualSource = "kind";
    } else if (currentPercent !== null) {
      usualPercent = currentPercent;
      usualSource = "course";
    }
    return {
      id: item.id,
      categoryName: (item.categoryId && nameByCategory.get(item.categoryId)) || "Uncategorized",
      kind,
      pointsPossible: item.pointsPossible,
      share: itemShareOfFinal(input, item.id),
      usualPercent,
      usualSource,
    };
  });

  return {
    earnedPercent: computeGrade(input, "zero").percent ?? 0,
    remainingShare: rows.reduce((s, r) => s + r.share, 0),
    rows,
  };
}

function overridesFor(input: CourseGradeInput, scores: Record<string, number>): ScoreOverrides {
  const out: ScoreOverrides = {};
  for (const item of remainingItems(input)) {
    const pct = scores[item.id];
    if (pct !== undefined) out[item.id] = (pct / 100) * item.pointsPossible;
  }
  return out;
}

/** Final grade when each remaining item scores the given percent (items not listed count as 0). */
export function projectFinal(input: CourseGradeInput, scores: Record<string, number>): number {
  return computeGrade(input, "zero", overridesFor(input, scores)).percent ?? 0;
}

/**
 * The percent this one item needs to reach `goal`, holding every other remaining item at `scores`.
 * Returns 0 when already reached, null when even 1000% on it is not enough.
 */
export function neededOn(
  input: CourseGradeInput,
  itemId: string,
  scores: Record<string, number>,
  goal: number,
): number | null {
  const at = (pct: number) => projectFinal(input, { ...scores, [itemId]: pct });
  if (at(0) >= goal - 1e-9) return 0;
  if (at(1000) < goal - 1e-9) return null;
  let lo = 0;
  let hi = 1000;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid) >= goal - 1e-9) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Every remaining item at its usual score (falls back to 0 when unknown). */
export function usualScores(model: WhatIfModel): Record<string, number> {
  return Object.fromEntries(model.rows.map((r) => [r.id, r.usualPercent ?? 0]));
}
