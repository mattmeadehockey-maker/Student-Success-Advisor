/**
 * Personal habits: the student's own score patterns (the analyses the old Habits tab drew) turned into one habit
 * each, worded with their own numbers. An analysis without enough graded work, or with no clear gap, gives nothing.
 * Pure: takes the analyses, so tests need no database.
 */

import { CLASS_CLEAR_GAP, DRIVER_MIN_GROUP } from "@/shared/config";
import type { MonthScore, SubmissionTiming, TimingBucketId } from "@/features/insights/lib/canvas-data";
import type { CrunchWeeks } from "@/features/insights/lib/crunch";
import type { PerformanceByKind } from "@/features/insights/lib/points-lost";
import type { Habit } from "./habit-bank";

export interface PatternInput {
  timing: SubmissionTiming;
  crunch: CrunchWeeks;
  kinds: PerformanceByKind;
  months: readonly MonthScore[];
}

export const PERSONAL_SOURCE = "Your scores";

const pct = (n: number) => `${Math.round(n)}%`;
const pts = (n: number) => {
  const r = Math.round(n);
  return `${r} ${r === 1 ? "point" : "points"}`;
};
const items = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

/** Earliest hand-in last, so "earlier" means a higher index. */
const TIMING_ORDER: TimingBucketId[] = ["late", "last-minute", "same-day", "few-days", "early"];

function timingHabit(t: SubmissionTiming): Habit | null {
  const solid = t.buckets.filter((b) => b.count >= DRIVER_MIN_GROUP && b.avg !== null);
  if (solid.length < 2) return null;
  const best = solid.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = solid.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const gap = best.avg! - worst.avg!;
  // Only when handing in earlier goes with the better score: that's a habit worth keeping.
  if (gap < CLASS_CLEAR_GAP || TIMING_ORDER.indexOf(best.id) <= TIMING_ORDER.indexOf(worst.id)) return null;
  return {
    id: "personal-timing",
    title:
      best.id === "early" || best.id === "few-days"
        ? "Hand work in a day or more early"
        : "Don't leave work to the last minute",
    why: `You score ${pts(gap)} higher on work turned in ${best.label.toLowerCase()} (${pct(best.avg!)} over ${items(best.count)}) than ${worst.label.toLowerCase()} (${pct(worst.avg!)}).`,
    source: PERSONAL_SOURCE,
  };
}

function crunchHabit(c: CrunchWeeks): Habit | null {
  const solid = c.groups.filter((g) => g.count >= DRIVER_MIN_GROUP && g.avg !== null);
  const light = solid.find((g) => g.id === "light");
  const heavy = solid.filter((g) => g.id !== "light").sort((a, b) => a.avg! - b.avg!)[0];
  if (!light || !heavy) return null;
  const gap = light.avg! - heavy.avg!;
  if (gap < CLASS_CLEAR_GAP) return null;
  const name = heavy.id === "crunch" ? "crunch weeks" : "busy weeks";
  return {
    id: "personal-crunch",
    title: `Get ahead the week before ${name}`,
    why: `You average ${pct(light.avg!)} in light weeks but ${pct(heavy.avg!)} in ${name} (${items(heavy.count)}). Starting early evens the load.`,
    source: PERSONAL_SOURCE,
  };
}

function kindHabit(k: PerformanceByKind): Habit | null {
  const solid = k.rows.filter((r) => r.count >= DRIVER_MIN_GROUP && r.type !== "other");
  if (solid.length < 2) return null;
  const weakest = solid.reduce((a, b) => (b.avg < a.avg ? b : a));
  const strongest = solid.reduce((a, b) => (b.avg > a.avg ? b : a));
  const gap = strongest.avg - weakest.avg;
  if (gap < CLASS_CLEAR_GAP) return null;
  const label = weakest.label.toLowerCase();
  const tested = weakest.type === "exam" || weakest.type === "quiz";
  return {
    id: `personal-kind-${weakest.type}`,
    title: tested ? `Take a practice test before ${label}` : `Give ${label} extra time`,
    why: `${weakest.label} are your lowest kind of work at ${pct(weakest.avg)} over ${items(weakest.count)}, against ${pct(strongest.avg)} on ${strongest.label.toLowerCase()}.`,
    source: PERSONAL_SOURCE,
  };
}

function monthsHabit(months: readonly MonthScore[]): Habit | null {
  const solid = months.filter((m) => m.count >= DRIVER_MIN_GROUP);
  if (solid.length < 2) return null;
  const first = solid[0];
  const last = solid.at(-1)!;
  const change = last.avg - first.avg;
  if (Math.abs(change) < CLASS_CLEAR_GAP) return null;
  return change < 0
    ? {
        id: "personal-months",
        title: `Go back to how you worked in ${first.label.split(" ")[0]}`,
        why: `Your average has gone from ${pct(first.avg)} in ${first.label} to ${pct(last.avg)} in ${last.label}.`,
        source: PERSONAL_SOURCE,
      }
    : {
        id: "personal-months",
        title: "Keep doing what changed this term",
        why: `Your average has risen from ${pct(first.avg)} in ${first.label} to ${pct(last.avg)} in ${last.label}.`,
        source: PERSONAL_SOURCE,
      };
}

/** The student's personal habits, strongest evidence first; empty when there isn't enough graded work. */
export function personalHabits(input: PatternInput): Habit[] {
  return [
    timingHabit(input.timing),
    crunchHabit(input.crunch),
    kindHabit(input.kinds),
    monthsHabit(input.months),
  ].filter((h): h is Habit => h !== null);
}
