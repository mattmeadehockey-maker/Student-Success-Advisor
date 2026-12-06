/**
 * Layer 2, ranking: every candidate gets a score, payoff x urgency x confidence, and the best few are kept for
 * each time frame. Duplicates, rejected advice and contradictions are removed here so the page never shows them.
 */

import { addDays } from "@/shared/lib/dates";
import type { Candidate, PlanConfidence, TimeFrame } from "./types";
import { PLAN_CAPS } from "@/shared/config";

/** How much a statistic's reliability counts: thin data counts for half. */
export const CONFIDENCE_WEIGHT: Record<PlanConfidence, number> = { low: 0.5, medium: 0.75, high: 1 };

/** Whole days from one "YYYY-MM-DD" to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const ms = (ymd: string) => Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** 1 for advice that is due now, falling as the date gets further away. Semester advice is always 1. */
export function urgencyOf(frame: TimeFrame, today: string, targetDate: string | null): number {
  if (frame === "semester" || targetDate === null) return 1;
  const days = Math.max(0, daysBetween(today, targetDate));
  return frame === "week" ? 1 / (1 + days / 3) : 1 / (1 + days / 14);
}

export function scored(c: Candidate, today: string): Candidate {
  const payoff = c.payoff.points;
  const urgency = urgencyOf(c.timeFrame, today, c.targetDate);
  const confidence = CONFIDENCE_WEIGHT[c.confidence];
  return { ...c, score: { payoff, urgency, confidence, total: payoff * urgency * confidence } };
}

export interface RankOptions {
  today: string;
  /** Keys the student marked "Not useful" recently; they are not shown again. */
  skipKeys: ReadonlySet<string>;
  /** Assignments and keys already used by a shorter time frame; a longer frame doesn't repeat them. */
  takenItems?: ReadonlySet<string>;
  takenKeys?: ReadonlySet<string>;
  cap?: number;
}

/** Scores, filters and keeps the best `cap` candidates of one time frame, best first. */
export function rankCandidates(candidates: readonly Candidate[], frame: TimeFrame, o: RankOptions): Candidate[] {
  const cap = o.cap ?? PLAN_CAPS[frame];
  const all = candidates
    .filter((c) => c.timeFrame === frame && !o.skipKeys.has(c.key) && !o.takenKeys?.has(c.key))
    .filter((c) => !(c.itemId && o.takenItems?.has(c.itemId)))
    .map((c) => scored(c, o.today))
    .sort((a, b) => b.score.total - a.score.total || a.key.localeCompare(b.key));

  const out: Candidate[] = [];
  const keys = new Set<string>();
  const items = new Set<string>();
  const groups = new Set<string>();
  for (const c of all) {
    if (out.length >= cap) break;
    if (keys.has(c.key)) continue;
    if (c.itemId && items.has(c.itemId)) continue;
    if (c.group && groups.has(c.group)) continue;
    keys.add(c.key);
    if (c.itemId) items.add(c.itemId);
    if (c.group) groups.add(c.group);
    out.push(c);
  }
  return out;
}

/** The Monday-to-Sunday days a time frame covers from today, for the page's strips. */
export function daysFrom(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, n) => addDays(today, n));
}
