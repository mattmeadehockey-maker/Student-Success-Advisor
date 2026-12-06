/**
 * Grade insights: "what does it take?" answers built on top of the engine.
 *
 * Pure functions, no DB/UI imports. Nothing here changes how a grade is
 * calculated; every number comes from computeGrade / requiredAverage.
 *
 * Vocabulary:
 * - pace: the student's own average. For each remaining item, the percent they
 *   currently earn in that item's category (or overall, if the category has no
 *   graded work yet).
 * - realistic plan: keep pace everywhere except the one category with the most
 *   grade still at stake, and solve for what that category needs.
 * - lever: how much one remaining item can move the final grade.
 */

import {
  UNCATEGORIZED_ID,
  computeGrade,
  currentGrade,
  itemShareOfFinal,
  remainingItems,
  requiredAverage,
} from "./engine";
import { letterFor } from "./scale";
import type { CourseGradeInput, GradeItem, ScoreOverrides } from "./types";
import { DEFAULT_GRADE_SCALE, SCORE_AIM_STRETCH_MARGIN } from "@/shared/config";

const EPS = 1e-9;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function categoryKey(input: CourseGradeInput, item: GradeItem): string {
  return item.categoryId && input.categories.some((c) => c.id === item.categoryId) ? item.categoryId : UNCATEGORIZED_ID;
}

/** Percent per remaining item → points overrides. */
function toPoints(input: CourseGradeInput, percentByItem: Record<string, number>): ScoreOverrides {
  const overrides: ScoreOverrides = {};
  for (const item of remainingItems(input)) {
    const pct = percentByItem[item.id];
    if (pct !== undefined) overrides[item.id] = (pct / 100) * item.pointsPossible;
  }
  return overrides;
}

// ---------------------------------------------------------------------------
// Pace
// ---------------------------------------------------------------------------

export interface PaceResult {
  /** Final grade if every remaining item scores at the student's average for its category. null with no graded work yet. */
  percent: number | null;
  letter: string | null;
  /** Assumed percent (0–100) for each remaining item. */
  assumedPercent: Record<string, number>;
}

export function paceProjection(input: CourseGradeInput): PaceResult {
  const scale = input.scale ?? DEFAULT_GRADE_SCALE;
  const current = currentGrade(input);
  const byCategory = new Map(current.categories.map((c) => [c.categoryId, c.percent]));
  const remaining = remainingItems(input);

  const assumedPercent: Record<string, number> = {};
  for (const item of remaining) {
    const basis = byCategory.get(categoryKey(input, item)) ?? current.percent;
    if (basis !== null && basis !== undefined) assumedPercent[item.id] = clamp(basis, 0, 100);
  }

  if (remaining.length > 0 && current.percent === null) return { percent: null, letter: null, assumedPercent };

  const final = computeGrade(input, "zero", toPoints(input, assumedPercent));
  return { percent: final.percent, letter: letterFor(final.percent, scale), assumedPercent };
}

// ---------------------------------------------------------------------------
// Realistic plan
// ---------------------------------------------------------------------------

export type RealisticStatus =
  /** Nothing left to do. */
  | "none-left"
  /** No graded work yet, so there is no pace to build on. */
  | "no-basis"
  /** Keeping pace already reaches the target. */
  | "on-pace"
  /** Pace everywhere except one category, which needs `focusPercent`. */
  | "needs-focus"
  /** Even a perfect focus category isn't enough; the plan spreads the needed average over everything. */
  | "stretch";

export interface RealisticPlan {
  status: RealisticStatus;
  focusCategoryId: string | null;
  focusCategoryName: string | null;
  /** Percent needed on each remaining item in the focus category (needs-focus only). */
  focusPercent: number | null;
  /** Suggested percent for each remaining item; empty when no plan reaches the target. */
  percentByItem: Record<string, number>;
}

export function realisticPlan(input: CourseGradeInput, targetPercent: number): RealisticPlan {
  const remaining = remainingItems(input);
  const none = { focusCategoryId: null, focusCategoryName: null, focusPercent: null, percentByItem: {} };
  if (remaining.length === 0) return { status: "none-left", ...none };

  const pace = paceProjection(input);
  if (pace.percent === null) return { status: "no-basis", ...none };
  if (pace.percent >= targetPercent - EPS) return { status: "on-pace", ...none, percentByItem: pace.assumedPercent };

  // Focus: the category with the most grade still to be earned.
  const share = new Map<string, number>();
  for (const item of remaining) {
    const key = categoryKey(input, item);
    share.set(key, (share.get(key) ?? 0) + itemShareOfFinal(input, item.id));
  }
  let focusId = categoryKey(input, remaining[0]);
  for (const [key, s] of share) if (s > (share.get(focusId) ?? 0) + EPS) focusId = key;
  const focusName = input.categories.find((c) => c.id === focusId)?.name ?? "Uncategorized";
  const inFocus = (item: GradeItem) => categoryKey(input, item) === focusId;

  const withFocusAt = (pct: number): Record<string, number> => {
    const out = { ...pace.assumedPercent };
    for (const item of remaining) if (inFocus(item)) out[item.id] = pct;
    return out;
  };
  const finalAt = (pct: number) => computeGrade(input, "zero", toPoints(input, withFocusAt(pct))).percent ?? 0;

  if (finalAt(100) < targetPercent - EPS) {
    const uniform = requiredAverage(input, targetPercent);
    const percentByItem =
      uniform.status === "achievable" && uniform.requiredPercent !== null
        ? Object.fromEntries(remaining.map((i) => [i.id, uniform.requiredPercent as number]))
        : {};
    return {
      status: "stretch",
      focusCategoryId: focusId,
      focusCategoryName: focusName,
      focusPercent: null,
      percentByItem,
    };
  }

  let lo = 0;
  let hi = 100;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (finalAt(mid) >= targetPercent - EPS) hi = mid;
    else lo = mid;
  }
  return {
    status: "needs-focus",
    focusCategoryId: focusId,
    focusCategoryName: focusName,
    focusPercent: hi,
    percentByItem: withFocusAt(hi),
  };
}

// ---------------------------------------------------------------------------
// Levers
// ---------------------------------------------------------------------------

export interface Lever {
  itemId: string;
  /** Share of the final grade this item is worth (0–100), before drop rules. */
  shareOfFinal: number;
  /** Points added to the final grade by 10 more percentage points on this item. */
  perTenPercent: number;
}

/** Remaining items, biggest effect on the final grade first. */
export function levers(input: CourseGradeInput): Lever[] {
  return remainingItems(input)
    .map((item) => {
      const share = itemShareOfFinal(input, item.id);
      return { itemId: item.id, shareOfFinal: share, perTenPercent: share / 10 };
    })
    .sort((a, b) => b.shareOfFinal - a.shareOfFinal);
}

// ---------------------------------------------------------------------------
// Highest reachable letter
// ---------------------------------------------------------------------------

export interface ReachableResult {
  letter: string | null;
  minPercent: number | null;
  /** Uniform percent needed on the remaining work for that letter (0 when already locked, null when nothing is left). */
  requiredPercent: number | null;
  /** Final grade if every remaining item scores 100%. */
  ceilingPercent: number | null;
}

export function highestReachable(input: CourseGradeInput): ReachableResult {
  const scale = [...(input.scale ?? DEFAULT_GRADE_SCALE)].sort((a, b) => b.minPercent - a.minPercent);
  // Any target works for the ceiling; it doesn't depend on the target.
  const probe = requiredAverage(input, scale[0]?.minPercent ?? 100);
  const ceiling = probe.ceilingPercent;
  if (ceiling === null) return { letter: null, minPercent: null, requiredPercent: null, ceilingPercent: null };

  const entry = scale.find((e) => ceiling >= e.minPercent - EPS);
  if (!entry) return { letter: null, minPercent: null, requiredPercent: null, ceilingPercent: ceiling };
  const required = requiredAverage(input, entry.minPercent);
  return {
    letter: entry.letter,
    minPercent: entry.minPercent,
    requiredPercent: required.requiredPercent,
    ceilingPercent: ceiling,
  };
}

// ---------------------------------------------------------------------------
// Drop rules
// ---------------------------------------------------------------------------

export interface DropNote {
  categoryId: string;
  categoryName: string;
  dropLowest: number;
  /** Items being dropped right now, with their scores. */
  dropped: { itemId: string; percent: number | null }[];
}

export function dropNotes(input: CourseGradeInput): DropNote[] {
  const current = currentGrade(input);
  const byId = new Map(input.items.map((i) => [i.id, i]));
  return input.categories
    .filter((c) => c.dropLowest > 0)
    .map((c) => {
      const result = current.categories.find((r) => r.categoryId === c.id);
      return {
        categoryId: c.id,
        categoryName: c.name,
        dropLowest: c.dropLowest,
        dropped: (result?.droppedItemIds ?? []).map((id) => {
          const item = byId.get(id);
          const percent =
            item && item.score !== null && item.pointsPossible > 0 ? (item.score / item.pointsPossible) * 100 : null;
          return { itemId: id, percent };
        }),
      };
    });
}

// ---------------------------------------------------------------------------
// Score goals
// ---------------------------------------------------------------------------

export interface ScoreGoal {
  /** Whole percent to aim for to stay on the realistic plan; 0 when the target is already locked in; null when no plan reaches it. */
  aimPercent: number | null;
  /** The plan is a stretch beyond the student's usual average. */
  stretch: boolean;
}

/** Aim for an upcoming item: the realistic plan's percent, rounded up. */
export function scoreGoal(input: CourseGradeInput, targetPercent: number, itemId: string): ScoreGoal | null {
  if (!remainingItems(input).some((i) => i.id === itemId)) return null;
  const required = requiredAverage(input, targetPercent);
  if (required.status === "locked") return { aimPercent: 0, stretch: false };
  const plan = realisticPlan(input, targetPercent);
  const pct = plan.percentByItem[itemId];
  if (pct === undefined) return { aimPercent: null, stretch: false };
  const pace = paceProjection(input).assumedPercent[itemId];
  return {
    aimPercent: Math.min(100, Math.ceil(pct - EPS)),
    stretch: pace === undefined || pct > pace + SCORE_AIM_STRETCH_MARGIN,
  };
}

// ---------------------------------------------------------------------------
// Change since the last grade
// ---------------------------------------------------------------------------

/** Change in the current grade between the last two history points; null with fewer than two. */
export function lastChange(points: { percent: number }[]): number | null {
  if (points.length < 2) return null;
  return points[points.length - 1].percent - points[points.length - 2].percent;
}
