/**
 * Where the grade loses ground.
 *
 * - Points lost: for every graded assignment, how many points of its course's final grade it cost. This comes
 *   from the grade engine ("what would the final grade be had this been perfect?"), so weights, drop-lowest
 *   and extra credit are all handled by the engine's own rules and nothing is re-derived here.
 * - Performance by type: how each kind of work scores, and how much of the lost points it holds.
 */

import { itemShareOfFinal, whatIf } from "@/shared/grades";
import { WORK_KINDS, WORK_KIND_LABEL, type WorkKind } from "@/shared/stats/kind-of-work";
import type { ScoredItem, StatsCourse } from "@/shared/stats/types";
import { mean } from "@/shared/stats/numbers";
import { type ScoredItemContext, scoredItems } from "@/shared/stats/scored-items";

// ---------------------------------------------------------------------------
// Points lost

export interface LostItem {
  itemId: string;
  courseId: string;
  code: string;
  color: string;
  title: string;
  categoryName: string;
  type: WorkKind;
  percent: number;
  /** Share of the course's final grade the assignment is worth, 0 to 100 (before any drop). */
  share: number;
  /** Points of the course's final grade this assignment cost: what the grade would gain had it been perfect. */
  lost: number;
}

/**
 * Every graded, counted assignment with the points of its course's final grade it cost. An item that is
 * dropped, excused, extra credit or already perfect costs nothing and is left out.
 */
export function lostItems(course: StatsCourse, ctx: ScoredItemContext): LostItem[] {
  const input = course.input;
  const base = whatIf(input, {}).final.percent;
  if (base === null) return [];
  const out: LostItem[] = [];
  for (const s of scoredItems(course, ctx)) {
    if (s.isExtraCredit || s.percent >= 100) continue;
    const perfect = whatIf(input, { [s.itemId]: s.possible }).final.percent ?? base;
    const lost = perfect - base;
    if (lost <= 1e-9) continue;
    out.push({
      itemId: s.itemId,
      courseId: course.id,
      code: course.code,
      color: course.color,
      title: s.title,
      categoryName: s.categoryName,
      type: s.type,
      percent: s.percent,
      share: itemShareOfFinal(input, s.itemId),
      lost,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Performance by assignment type

export interface KindRow {
  type: WorkKind;
  label: string;
  /** Average score on this kind of work, across all courses. */
  avg: number;
  count: number;
  /** Points of final grade lost on this kind of work, across all courses. */
  lost: number;
  /** Share of all lost points that sit in this type, 0 to 100. */
  lostShare: number;
}

export interface PerformanceByKind {
  rows: KindRow[];
  takeaway: string | null;
  sample: number;
}

export function performanceByKind(courses: readonly StatsCourse[], ctx: ScoredItemContext): PerformanceByKind {
  const scores = new Map<WorkKind, number[]>();
  for (const c of courses) {
    for (const s of scoredItems(c, ctx) as ScoredItem[]) {
      if (s.isExtraCredit) continue;
      scores.set(s.type, [...(scores.get(s.type) ?? []), s.percent]);
    }
  }
  const lostByKind = new Map<WorkKind, number>();
  for (const c of courses) {
    for (const item of lostItems(c, ctx)) lostByKind.set(item.type, (lostByKind.get(item.type) ?? 0) + item.lost);
  }
  const totalLost = [...lostByKind.values()].reduce((s, v) => s + v, 0);

  const rows: KindRow[] = WORK_KINDS.flatMap((type) => {
    const list = scores.get(type);
    if (!list || list.length === 0) return [];
    const lost = lostByKind.get(type) ?? 0;
    return [
      {
        type,
        label: WORK_KIND_LABEL[type],
        avg: mean(list)!,
        count: list.length,
        lost,
        lostShare: totalLost > 0 ? (lost / totalLost) * 100 : 0,
      },
    ];
  });

  const sample = rows.reduce((s, r) => s + r.count, 0);
  let takeaway: string | null = null;
  const biggestLoss = [...rows].sort((a, b) => b.lost - a.lost)[0];
  if (biggestLoss && totalLost > 0) {
    const weakest = [...rows].sort((a, b) => a.avg - b.avg)[0];
    const share = Math.round(biggestLoss.lostShare);
    takeaway =
      weakest.type === biggestLoss.type || rows.length < 2
        ? `The biggest share of your lost points (${share}%) is in ${biggestLoss.label.toLowerCase()}, which is also where your average is lowest (${Math.round(biggestLoss.avg)}%).`
        : `The biggest share of your lost points (${share}%) is in ${biggestLoss.label.toLowerCase()}, though your lowest average (${Math.round(weakest.avg)}%) is in ${weakest.label.toLowerCase()}.`;
  }
  return { rows, takeaway, sample };
}
