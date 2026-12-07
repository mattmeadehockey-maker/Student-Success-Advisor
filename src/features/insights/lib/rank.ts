/**
 * Insights, ranked: one score per insight so the page can list the ones that matter most for this student first.
 * score = how much to trust it (sample size) x how actionable it is x how big the finding is. An insight with too few
 * graded scores is left out of the ranking; the page folds it into "more insights will appear as you add data".
 */

import { confidenceFor } from "@/shared/stats/confidence";

export type InsightKind = "action" | "context";

export interface InsightInput {
  id: string;
  /** Graded scores the insight is built from. */
  sample: number;
  /** How big the finding is, 0 (nothing to see) to 1 (very large). */
  strength: number;
  /** "action" is something to do something about; "context" describes where things stand. */
  kind: InsightKind;
}

export interface RankedInsight {
  id: string;
  score: number;
}

const CONFIDENCE_WEIGHT = { low: 0.5, medium: 0.75, high: 1 } as const;
const KIND_WEIGHT: Record<InsightKind, number> = { action: 1, context: 0.6 };

/** Points that count as a full-strength gap (a 10 point difference between two groups of scores). */
export const FULL_GAP = 10;

/** A gap or change in points as 0–1 strength; the sign does not matter. */
export function strengthOfGap(points: number | null | undefined): number {
  if (points === null || points === undefined || !Number.isFinite(points)) return 0;
  return Math.min(Math.abs(points) / FULL_GAP, 1);
}

export function scoreInsight(i: InsightInput): number | null {
  const confidence = confidenceFor(i.sample);
  if (confidence === "hidden") return null;
  const strength = Math.min(Math.max(i.strength, 0), 1);
  return CONFIDENCE_WEIGHT[confidence] * KIND_WEIGHT[i.kind] * strength;
}

/**
 * Best first. Insights with no finding (strength 0) and ones below the data threshold are left out. Equal scores keep
 * the order they were given, which is the "most actionable first" order.
 */
export function rankInsights(inputs: readonly InsightInput[]): RankedInsight[] {
  return inputs
    .map((i, order) => ({ id: i.id, score: scoreInsight(i), order }))
    .filter((r): r is { id: string; score: number; order: number } => r.score !== null && r.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map(({ id, score }) => ({ id, score }));
}
