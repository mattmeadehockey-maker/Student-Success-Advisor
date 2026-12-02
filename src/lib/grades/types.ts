/**
 * Grade engine types.
 *
 * The engine is a pure module: it imports nothing from the DB, UI or network
 * layers. Callers map their own records onto these shapes.
 *
 * Units: scores and pointsPossible are in points; every "percent" is 0–100.
 */

export type GradingMode = "weighted" | "points";

export type AssignmentStatus =
  | "upcoming"
  | "submitted"
  | "graded"
  | "missing"
  | "excused";

export interface GradeCategory {
  id: string;
  name: string;
  /** Percent of the final grade (0–100). Ignored in points mode. */
  weight: number;
  /** Drop this many items from the category (Canvas-style: the ones that hurt the grade most). */
  dropLowest: number;
}

export interface GradeItem {
  id: string;
  /** null (or an id not in `categories`) puts the item in an implicit "Uncategorized" bucket. */
  categoryId: string | null;
  pointsPossible: number;
  /** Points earned, or null if not graded yet. */
  score: number | null;
  status: AssignmentStatus;
  /** Earned points count toward the numerator only. */
  isExtraCredit: boolean;
  /** Never removed by drop-lowest rules. */
  neverDrop?: boolean;
}

export interface GradeScaleEntry {
  letter: string;
  minPercent: number;
}

export interface CourseGradeInput {
  mode: GradingMode;
  categories: GradeCategory[];
  items: GradeItem[];
  /** Defaults to DEFAULT_GRADE_SCALE. */
  scale?: GradeScaleEntry[];
}

/** How to treat items that have no score yet. */
export type UngradedPolicy =
  /** Leave them out (Canvas "current score"). */
  | "exclude"
  /** Count them as 0 (Canvas "final score"). */
  | "zero";

/** Hypothetical scores, in points, keyed by item id. */
export type ScoreOverrides = Record<string, number>;

export interface CategoryResult {
  categoryId: string;
  name: string;
  weight: number;
  /** Earned points that count (kept regular items + extra credit). */
  earned: number;
  /** Possible points that count (kept regular items only). */
  possible: number;
  /** earned / possible as 0–100, or null if nothing in the category counts yet. */
  percent: number | null;
  /** Percentage points this category adds to the overall grade, or null if it doesn't count. */
  contribution: number | null;
  countedItemIds: string[];
  droppedItemIds: string[];
}

export interface GradeResult {
  /** Overall grade 0–100 (can exceed 100 with extra credit), or null if nothing counts yet. */
  percent: number | null;
  letter: string | null;
  categories: CategoryResult[];
}

export interface WhatIfResult {
  /** Current score with the hypothetical scores applied; other ungraded items left out. */
  current: GradeResult;
  /** Final score with the hypothetical scores applied; other ungraded items count as 0. */
  final: GradeResult;
}

export type RequiredStatus = "locked" | "achievable" | "impossible";

export interface RequiredAverageResult {
  status: RequiredStatus;
  /**
   * Uniform percent needed on every remaining item.
   * 0 when locked in; may exceed 100 when impossible; null when there is no
   * remaining work (or the target is out of reach even at 1000%).
   */
  requiredPercent: number | null;
  targetPercent: number;
  /** Final grade if every remaining item scores 0. */
  floorPercent: number | null;
  /** Final grade if every remaining item scores 100%. */
  ceilingPercent: number | null;
  remainingItemIds: string[];
}

export type CourseStanding = "on-track" | "watch" | "at-risk" | "no-data";
