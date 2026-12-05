/**
 * Improving or slipping, by class: the average of the first half of a student's scores in a class against the
 * average of the second half. Only the student's own scores are used.
 */

import { insightItems, mean, scoredItems, type ScoredItemContext } from "./shared";
import { inOrder } from "./standing";
import type { StatsCourse } from "./types";

/** A class needs at least this many scores before its two halves mean anything. */
export const DIRECTION_MIN_SCORES = 4;
/** A change smaller than this many points is "steady". */
export const DIRECTION_STEADY_WITHIN = 2;

export type DirectionKind = "improving" | "slipping" | "steady";

export interface ClassDirection {
  courseId: string;
  code: string;
  color: string;
  /** Average of the older half of the scores, and of the newer half (a middle score is left out). */
  first: number;
  second: number;
  /** Second minus first, in points. */
  change: number;
  scores: number;
  kind: DirectionKind;
}

export interface DirectionResult {
  rows: ClassDirection[];
  takeaway: string | null;
  sample: number;
}

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

export function improvingOrSlipping(courses: readonly StatsCourse[], ctx: ScoredItemContext): DirectionResult {
  const rows: ClassDirection[] = [];
  let sample = 0;
  for (const course of courses) {
    const percents = inOrder(insightItems(course, ctx)).map((s) => s.percent);
    sample += scoredItems(course, ctx).length;
    if (percents.length < DIRECTION_MIN_SCORES) continue;
    const half = Math.floor(percents.length / 2);
    const first = mean(percents.slice(0, half))!;
    const second = mean(percents.slice(percents.length - half))!;
    const change = second - first;
    rows.push({
      courseId: course.id,
      code: course.code,
      color: course.color,
      first,
      second,
      change,
      scores: percents.length,
      kind: Math.abs(change) < DIRECTION_STEADY_WITHIN ? "steady" : change > 0 ? "improving" : "slipping",
    });
  }
  rows.sort((a, b) => b.change - a.change || a.code.localeCompare(b.code));

  let takeaway: string | null = null;
  const best = rows[0];
  const worst = rows[rows.length - 1];
  if (rows.length > 0) {
    if (best.kind === "improving" && worst.kind === "slipping")
      takeaway = `${best.code} is improving (+${one(best.change)} pts) while ${worst.code} is slipping (${one(worst.change)} pts).`;
    else if (best.kind === "improving")
      takeaway = `${best.code} is improving: your newer scores average ${one(best.change)} pts higher than your older ones.`;
    else if (worst.kind === "slipping")
      takeaway = `${worst.code} is slipping: your newer scores average ${one(Math.abs(worst.change))} pts lower than your older ones.`;
    else takeaway = "Your scores are steady in every class.";
  }
  return { rows, takeaway, sample };
}
