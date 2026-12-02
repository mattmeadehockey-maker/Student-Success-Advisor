/**
 * Grade engine: pure functions, no DB/UI imports.
 *
 * Rules (chosen to match Canvas where Canvas has an answer):
 * - Excused items are removed from numerator and denominator.
 * - Missing items with no score count as 0.
 * - A recorded score always counts, whatever the status.
 * - Extra-credit items (or items worth 0 points) add earned points to their
 *   category's numerator only. They are never dropped and never "required".
 * - Drop-lowest picks the items whose removal maximizes the category percent
 *   (see drop.ts). At least one item is kept unless never-drop items remain.
 *   In "current" mode drops apply to graded items only; in "final" mode
 *   ungraded items count as 0 and are usually the ones dropped.
 * - Weighted mode: categories with nothing counted are left out and the rest
 *   are rescaled — but only when their weights total under 100. Weights that
 *   total 100 or more are not scaled down, so a category pushing the total past
 *   100 acts as extra credit (Canvas does the same).
 * - Points mode: total earned / total possible; weights are ignored, drop
 *   rules still apply per category.
 */

import { selectKept } from "./drop";
import { DEFAULT_GRADE_SCALE, letterFor } from "./scale";
import type {
  CategoryResult,
  CourseGradeInput,
  CourseStanding,
  GradeCategory,
  GradeItem,
  GradeResult,
  RequiredAverageResult,
  ScoreOverrides,
  UngradedPolicy,
  WhatIfResult,
} from "./types";

const EPS = 1e-9;
export const UNCATEGORIZED_ID = "__uncategorized__";

/** How far (in percentage points) the required average may sit above the current grade before a course is "at risk". */
export const WATCH_MARGIN = 3;

// ---------------------------------------------------------------------------
// Item classification
// ---------------------------------------------------------------------------

/** Counts toward the denominator (not extra credit, worth > 0 points). */
export function isRegular(item: GradeItem): boolean {
  return !item.isExtraCredit && item.pointsPossible > 0;
}

/** Not excused, not missing, and no score yet. */
export function isUngraded(item: GradeItem): boolean {
  return (
    item.status !== "excused" &&
    item.status !== "missing" &&
    (item.score === null || item.score === undefined)
  );
}

function effectiveScore(
  item: GradeItem,
  policy: UngradedPolicy,
  overrides: ScoreOverrides | undefined,
): number | null {
  if (item.status === "excused") return null;
  const override = overrides?.[item.id];
  if (override !== undefined) return override;
  if (item.score !== null && item.score !== undefined) return item.score;
  if (item.status === "missing") return 0;
  return policy === "zero" ? 0 : null;
}

// ---------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------

interface Bucket {
  category: GradeCategory;
  items: GradeItem[];
}

function bucketize(input: CourseGradeInput): Bucket[] {
  const byId = new Map<string, Bucket>();
  const buckets: Bucket[] = [];
  for (const category of input.categories) {
    const bucket = { category, items: [] as GradeItem[] };
    byId.set(category.id, bucket);
    buckets.push(bucket);
  }
  let uncategorized: Bucket | undefined;
  for (const item of input.items) {
    const bucket = item.categoryId ? byId.get(item.categoryId) : undefined;
    if (bucket) {
      bucket.items.push(item);
    } else {
      uncategorized ??= {
        category: { id: UNCATEGORIZED_ID, name: "Uncategorized", weight: 0, dropLowest: 0 },
        items: [],
      };
      uncategorized.items.push(item);
    }
  }
  if (uncategorized) buckets.push(uncategorized);
  return buckets;
}

// ---------------------------------------------------------------------------
// Category + overall computation
// ---------------------------------------------------------------------------

function computeCategory(
  bucket: Bucket,
  policy: UngradedPolicy,
  overrides: ScoreOverrides | undefined,
): Omit<CategoryResult, "contribution"> {
  const { category } = bucket;
  const counted: { item: GradeItem; score: number }[] = [];
  for (const item of bucket.items) {
    const score = effectiveScore(item, policy, overrides);
    if (score !== null) counted.push({ item, score });
  }

  const regular = counted.filter((c) => isRegular(c.item));
  const bonus = counted.filter((c) => !isRegular(c.item));
  const fixed = regular.filter((c) => c.item.neverDrop);
  const candidates = regular.filter((c) => !c.item.neverDrop);

  const fixedTotals = {
    score: fixed.reduce((s, c) => s + c.score, 0),
    possible: fixed.reduce((s, c) => s + c.item.pointsPossible, 0),
  };
  const minKeep = fixed.length > 0 ? 0 : Math.min(1, candidates.length);
  const keepCount = Math.max(candidates.length - Math.max(0, category.dropLowest), minKeep);

  const kept = selectKept(
    candidates.map((c) => ({ id: c.item.id, score: c.score, possible: c.item.pointsPossible })),
    keepCount,
    fixedTotals,
  );
  const keptIds = new Set(kept.map((k) => k.id));

  const earned =
    fixedTotals.score +
    kept.reduce((s, k) => s + k.score, 0) +
    bonus.reduce((s, c) => s + c.score, 0);
  const possible = fixedTotals.possible + kept.reduce((s, k) => s + k.possible, 0);

  return {
    categoryId: category.id,
    name: category.name,
    weight: category.weight,
    earned,
    possible,
    percent: possible > 0 ? (earned / possible) * 100 : null,
    countedItemIds: [
      ...fixed.map((c) => c.item.id),
      ...candidates.filter((c) => keptIds.has(c.item.id)).map((c) => c.item.id),
      ...bonus.map((c) => c.item.id),
    ],
    droppedItemIds: candidates.filter((c) => !keptIds.has(c.item.id)).map((c) => c.item.id),
  };
}

/** Low-level entry point; most callers want currentGrade / projectedFinal / whatIf. */
export function computeGrade(
  input: CourseGradeInput,
  policy: UngradedPolicy,
  overrides?: ScoreOverrides,
): GradeResult {
  const scale = input.scale ?? DEFAULT_GRADE_SCALE;
  const partial = bucketize(input).map((b) => computeCategory(b, policy, overrides));

  let percent: number | null = null;
  let categories: CategoryResult[];

  if (input.mode === "weighted") {
    const active = partial.filter((c) => c.percent !== null && c.weight > 0);
    const totalWeight = active.reduce((s, c) => s + c.weight, 0);
    const denom = totalWeight < 100 ? totalWeight : 100;
    categories = partial.map((c) => ({
      ...c,
      contribution:
        c.percent !== null && c.weight > 0 && denom > 0 ? (c.percent * c.weight) / denom : null,
    }));
    if (denom > 0) {
      percent = categories.reduce((s, c) => s + (c.contribution ?? 0), 0);
    }
  } else {
    const possible = partial.reduce((s, c) => s + c.possible, 0);
    categories = partial.map((c) => ({
      ...c,
      contribution:
        possible > 0 && (c.possible > 0 || c.earned > 0) ? (c.earned / possible) * 100 : null,
    }));
    if (possible > 0) {
      percent = (partial.reduce((s, c) => s + c.earned, 0) / possible) * 100;
    }
  }

  return { percent, letter: letterFor(percent, scale), categories };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Grade on graded work only (Canvas "current score"). */
export function currentGrade(input: CourseGradeInput): GradeResult {
  return computeGrade(input, "exclude");
}

/** Grade if every ungraded item scored 0 (Canvas "final score"). */
export function projectedFinal(input: CourseGradeInput): GradeResult {
  return computeGrade(input, "zero");
}

/**
 * Recompute with hypothetical scores (points, keyed by item id). Overrides on
 * excused items are ignored.
 */
export function whatIf(input: CourseGradeInput, hypothetical: ScoreOverrides): WhatIfResult {
  return {
    current: computeGrade(input, "exclude", hypothetical),
    final: computeGrade(input, "zero", hypothetical),
  };
}

/** Remaining work the target calculator solves for: ungraded, non-excused, non-extra-credit. */
export function remainingItems(input: CourseGradeInput): GradeItem[] {
  return input.items.filter((i) => isUngraded(i) && isRegular(i));
}

/**
 * The uniform percent needed on every remaining item to finish at
 * `targetPercent`. Solved by bisection, which is exact here because the final
 * grade never goes down as the uniform score goes up (drops included).
 */
export function requiredAverage(
  input: CourseGradeInput,
  targetPercent: number,
): RequiredAverageResult {
  const remaining = remainingItems(input);
  const remainingItemIds = remaining.map((i) => i.id);

  const finalAt = (pct: number): number => {
    const overrides: ScoreOverrides = {};
    for (const item of remaining) overrides[item.id] = (pct / 100) * item.pointsPossible;
    return computeGrade(input, "zero", overrides).percent ?? 0;
  };

  if (remaining.length === 0) {
    const final = projectedFinal(input).percent;
    const reached = final !== null && final >= targetPercent - EPS;
    return {
      status: reached ? "locked" : "impossible",
      requiredPercent: null,
      targetPercent,
      floorPercent: final,
      ceilingPercent: final,
      remainingItemIds,
    };
  }

  const floorPercent = finalAt(0);
  const ceilingPercent = finalAt(100);
  const base = { targetPercent, floorPercent, ceilingPercent, remainingItemIds };

  if (floorPercent >= targetPercent - EPS) {
    return { ...base, status: "locked", requiredPercent: 0 };
  }

  let hi = 100;
  if (ceilingPercent < targetPercent - EPS) {
    hi = 1000;
    if (finalAt(hi) < targetPercent - EPS) {
      return { ...base, status: "impossible", requiredPercent: null };
    }
  }

  let lo = 0;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (finalAt(mid) >= targetPercent - EPS) hi = mid;
    else lo = mid;
  }

  return {
    ...base,
    status: hi <= 100 + EPS ? "achievable" : "impossible",
    requiredPercent: hi,
  };
}

/**
 * Share of the final grade (0–100) a single item is worth, before drops.
 * Extra-credit and excused items are worth 0.
 */
export function itemShareOfFinal(input: CourseGradeInput, itemId: string): number {
  const buckets = bucketize(input);
  const live = (i: GradeItem) => i.status !== "excused" && isRegular(i);
  const bucket = buckets.find((b) => b.items.some((i) => i.id === itemId));
  const item = bucket?.items.find((i) => i.id === itemId);
  if (!bucket || !item || !live(item)) return 0;

  if (input.mode === "points") {
    const total = input.items.filter(live).reduce((s, i) => s + i.pointsPossible, 0);
    return total > 0 ? (item.pointsPossible / total) * 100 : 0;
  }

  const possibleIn = (b: Bucket) =>
    b.items.filter(live).reduce((s, i) => s + i.pointsPossible, 0);
  const totalWeight = buckets
    .filter((b) => b.category.weight > 0 && possibleIn(b) > 0)
    .reduce((s, b) => s + b.category.weight, 0);
  const denom = totalWeight < 100 ? totalWeight : 100;
  const categoryPossible = possibleIn(bucket);
  if (denom <= 0 || categoryPossible <= 0 || bucket.category.weight <= 0) return 0;
  return (bucket.category.weight / denom) * (item.pointsPossible / categoryPossible) * 100;
}

/**
 * On track: required average at or below the current grade (or locked in).
 * Watch: required average up to WATCH_MARGIN points above current.
 * At risk: more than that, or impossible.
 */
export function courseStanding(
  current: number | null,
  required: RequiredAverageResult,
): CourseStanding {
  if (required.status === "locked") return "on-track";
  if (required.status === "impossible") return "at-risk";
  if (current === null || required.requiredPercent === null) return "no-data";
  const gap = required.requiredPercent - current;
  if (gap <= EPS) return "on-track";
  if (gap <= WATCH_MARGIN + EPS) return "watch";
  return "at-risk";
}
