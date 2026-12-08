/**
 * Statistics that need what Canvas says about submissions and about the class:
 * - submissionTiming: average score by how early the work was handed in.
 *
 * Canvas shows submission times only for work handed in through it, so the statistic reports a sample of 0 (and the
 * page says "not enough data") when it has nothing to compare.
 */

import type { StatsCourse } from "@/shared/stats/types";
import {
  CLASS_CLEAR_GAP,
  DRIVER_MIN_GROUP,
  TIMING_FEW_DAYS_HOURS,
  TIMING_LAST_MINUTE_HOURS,
  TIMING_SAME_DAY_HOURS,
} from "@/shared/config";
import { ymdInTz } from "@/shared/lib/dates";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext } from "@/shared/stats/scored-items";

const HOUR = 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${Math.round(n)}%`;
const points = (n: number) => `${round1(Math.abs(n))}`;

/** Each scored item with the Canvas extras of the assignment it came from. */
function withExtras(courses: readonly StatsCourse[], ctx: ScoredItemContext) {
  return courses.flatMap((course) => {
    const byId = new Map(course.items.map((i) => [i.id, i]));
    return insightItems(course, ctx).flatMap((scored) => {
      const item = byId.get(scored.itemId);
      return item ? [{ course, scored, item }] : [];
    });
  });
}

// ---------------------------------------------------------------------------
// Submission timing

export type TimingBucketId = "late" | "last-minute" | "same-day" | "few-days" | "early";

export interface TimingBucket {
  id: TimingBucketId;
  label: string;
  count: number;
  /** Average score, 0–100; null with no work in the bucket. */
  avg: number | null;
}

export interface SubmissionTiming {
  /** Latest first to earliest last, so the chart reads from "late" to "3+ days early". */
  buckets: TimingBucket[];
  /** Graded work with both a deadline and a submission time, once there is enough to compare; otherwise 0. */
  sample: number;
  takeaway: string | null;
  /** What Canvas gave us, so a thin chart can say why: graded items, those with a deadline and submission time, those late. */
  coverage: { graded: number; timed: number; late: number };
  /** A plain line about whatever timed work there is, for when there isn't enough to compare groups; null with none. */
  fallback: string | null;
}

const BUCKETS: { id: TimingBucketId; label: string }[] = [
  { id: "late", label: "Late" },
  { id: "last-minute", label: "Under 2 hours early" },
  { id: "same-day", label: "2–24 hours early" },
  { id: "few-days", label: "1–3 days early" },
  { id: "early", label: "3+ days early" },
];

export function timingBucketOf(hoursEarly: number): TimingBucketId {
  if (hoursEarly < 0) return "late";
  if (hoursEarly < TIMING_LAST_MINUTE_HOURS) return "last-minute";
  if (hoursEarly < TIMING_SAME_DAY_HOURS) return "same-day";
  if (hoursEarly < TIMING_FEW_DAYS_HOURS) return "few-days";
  return "early";
}

export function submissionTiming(courses: readonly StatsCourse[], ctx: ScoredItemContext): SubmissionTiming {
  const groups = new Map<TimingBucketId, number[]>(BUCKETS.map((b) => [b.id, []]));
  let graded = 0;
  for (const { scored, item } of withExtras(courses, ctx)) {
    graded++;
    if (!item.submittedAt || !item.dueAt) continue;
    const hoursEarly = (item.dueAt.getTime() - item.submittedAt.getTime()) / HOUR;
    groups.get(timingBucketOf(hoursEarly))!.push(scored.percent);
  }
  const buckets: TimingBucket[] = BUCKETS.map((b) => {
    const list = groups.get(b.id)!;
    return { id: b.id, label: b.label, count: list.length, avg: mean(list) };
  });
  const total = buckets.reduce((s, b) => s + b.count, 0);
  const late = buckets.find((b) => b.id === "late")?.count ?? 0;
  const coverage = { graded, timed: total, late };
  const fallback =
    total === 0
      ? null
      : late === 0
        ? `All ${total} timed ${total === 1 ? "item was" : "items were"} handed in on time or early.`
        : `${total - late} of ${total} timed ${total === 1 ? "item was" : "items were"} handed in on time or early; ${late} ${late === 1 ? "was" : "were"} late.`;

  // A comparison needs two buckets with enough work in each.
  const solid = buckets.filter((b) => b.count >= DRIVER_MIN_GROUP && b.avg !== null);
  if (solid.length < 2) return { buckets, sample: 0, takeaway: null, coverage, fallback };

  const best = solid.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = solid.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const gap = best.avg! - worst.avg!;
  const takeaway =
    gap < CLASS_CLEAR_GAP
      ? `When you hand work in makes little difference to your score: every group with enough work averages within ${points(gap)} points of the others.`
      : `Your best scores come from work handed in ${best.label.toLowerCase()} (${pct(best.avg!)} over ${best.count}), against ${pct(worst.avg!)} for work handed in ${worst.label.toLowerCase()} (${worst.count}). That's a pattern in your scores, not proof the timing causes it.`;
  return { buckets, sample: total, takeaway, coverage, fallback };
}

// ---------------------------------------------------------------------------
// Score by month

export interface MonthScore {
  /** "2026-09". */
  month: string;
  /** "Sep 2026". */
  label: string;
  count: number;
  avg: number;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Average score on graded work by the month it was due, oldest first. Needs no submission times, so it works from the
 * first few grades; work with no due date is left out.
 */
export function scoreByMonth(courses: readonly StatsCourse[], ctx: ScoredItemContext): MonthScore[] {
  const groups = new Map<string, number[]>();
  for (const { scored, item } of withExtras(courses, ctx)) {
    if (!item.dueAt) continue;
    const month = ymdInTz(item.dueAt, ctx.timeZone).slice(0, 7);
    groups.set(month, [...(groups.get(month) ?? []), scored.percent]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, list]) => ({
      month,
      label: `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`,
      count: list.length,
      avg: mean(list)!,
    }));
}
