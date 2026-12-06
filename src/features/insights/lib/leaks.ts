/**
 * Section 4, "Where points leak": where the grade and the GPA lose ground.
 *
 * - The GPA waterfall steps down from the top of the student's scale to this semester's GPA, one course at a time.
 * - Points lost: for every graded assignment, how many points of its course's final grade it cost. This comes
 *   from the grade engine ("what would the final grade be had this been perfect?"), so weights, drop-lowest
 *   and extra credit are all handled by the engine's own rules and nothing is re-derived here.
 * - Performance by type: how each kind of work scores, and how much of the lost points it holds.
 */

import { computeGpa, pointsFor, type GradeScaleRow } from "@/shared/gpa";
import { currentGrade, itemShareOfFinal, letterFor, whatIf } from "@/shared/grades";
import { ASSIGNMENT_TYPES, ASSIGNMENT_TYPE_LABEL, type AssignmentType } from "@/shared/stats/assignment-type";
import type { ScoredItem, StatsCourse } from "@/shared/stats/types";
import { DEFAULT_GRADE_SCALE, LEADERBOARD_SIZE } from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { type ScoredItemContext, scoredItems } from "@/shared/stats/scored-items";

const points = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

// ---------------------------------------------------------------------------
// GPA waterfall

export interface WaterfallStep {
  courseId: string;
  code: string;
  name: string;
  color: string;
  credits: number;
  letter: string;
  /** GPA points the letter is worth. */
  gradePoints: number;
  /** GPA points this course takes off the semester GPA (credit-weighted). */
  loss: number;
}

export interface GpaWaterfall {
  /** The most GPA points the scale gives (4.00 on the default scale). */
  top: number;
  /** The semester GPA, rounded as everywhere else; null when no course counts. */
  gpa: number | null;
  credits: number;
  /** Counted courses, biggest loss first. */
  steps: WaterfallStep[];
  /** Courses left out of the GPA, and why. */
  skipped: { code: string; reason: string }[];
  /** Graded scores in the counted courses. */
  sample: number;
  takeaway: string | null;
}

const SKIP_REASON: Record<string, string> = {
  "pass-fail": "Pass / Fail",
  "no-credits": "no credits entered",
  "no-grade": "nothing graded yet",
  "no-points": "its letter isn't on your scale",
};

export function gpaWaterfall(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  ctx: ScoredItemContext,
): GpaWaterfall {
  const top = Math.max(0, ...scaleRows.map((r) => r.points)) || 4;
  const letterOf = (c: StatsCourse) =>
    letterFor(currentGrade(c.input).percent, c.input.scale ?? [...DEFAULT_GRADE_SCALE]);

  // The same GPA function the Dashboard uses decides which courses count and what the GPA is.
  const result = computeGpa(
    courses.map((c) => ({
      id: c.id,
      code: c.code,
      targetGrade: c.targetGrade,
      gradedCredits: c.gradedCredits,
      letter: letterOf(c),
    })),
    scaleRows,
  );
  const skippedIds = new Map(result.skipped.map((s) => [s.id, s]));

  const steps: WaterfallStep[] = [];
  for (const c of courses) {
    if (skippedIds.has(c.id)) continue;
    const letter = letterOf(c)!;
    const gradePoints = pointsFor(scaleRows, letter)!;
    const credits = c.gradedCredits!;
    steps.push({
      courseId: c.id,
      code: c.code,
      name: c.name,
      color: c.color,
      credits,
      letter,
      gradePoints,
      loss: (credits * (top - gradePoints)) / result.credits,
    });
  }
  steps.sort((a, b) => b.loss - a.loss || a.code.localeCompare(b.code));

  const sample = courses.filter((c) => !skippedIds.has(c.id)).reduce((s, c) => s + scoredItems(c, ctx).length, 0);

  let takeaway: string | null = null;
  if (result.gpa !== null && steps.length > 0) {
    const gap = top - result.gpa;
    const worst = steps[0];
    if (gap < 0.005) takeaway = `Every class that counts is at the top of your scale (${top.toFixed(2)}).`;
    else if (steps[1] && steps[1].loss < 0.005)
      takeaway = `${worst.code} (${worst.letter}) is the only class below the top of your scale, costing ${worst.loss.toFixed(2)} GPA points.`;
    else if (steps.length === 1)
      takeaway = `${worst.code} (${worst.letter}) is your whole GPA: ${result.gpa.toFixed(2)}.`;
    else
      takeaway = `${worst.code} (${worst.letter}) takes the most off your GPA: ${worst.loss.toFixed(2)} of the ${gap.toFixed(2)} points below ${top.toFixed(2)}.`;
  }

  return {
    top,
    gpa: result.gpa,
    credits: result.credits,
    steps,
    skipped: result.skipped.map((s) => ({ code: s.code, reason: SKIP_REASON[s.reason] ?? s.reason })),
    sample: result.gpa === null ? 0 : sample,
    takeaway,
  };
}

// ---------------------------------------------------------------------------
// Points lost

export interface LostItem {
  itemId: string;
  courseId: string;
  code: string;
  color: string;
  title: string;
  categoryName: string;
  type: AssignmentType;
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

export interface PointsLost {
  /** The biggest leaks across all courses, most lost first. */
  top: LostItem[];
  /** Everything lost across all courses, in each course's own final-grade points. */
  total: number;
  /** Graded scores the figures come from. */
  sample: number;
  takeaway: string | null;
}

export function pointsLost(courses: readonly StatsCourse[], ctx: ScoredItemContext): PointsLost {
  const all = courses.flatMap((c) => lostItems(c, ctx));
  all.sort((a, b) => b.lost - a.lost || a.title.localeCompare(b.title));
  const total = all.reduce((s, i) => s + i.lost, 0);
  const sample = courses.reduce((s, c) => s + scoredItems(c, ctx).length, 0);
  const top = all.slice(0, LEADERBOARD_SIZE);
  let takeaway: string | null = null;
  if (top.length > 0) {
    const first = top[0];
    const topShare = (top.reduce((s, i) => s + i.lost, 0) / total) * 100;
    takeaway = `${first.title} in ${first.code} cost the most: ${points(first.lost)} pts of that class's final grade. The top ${top.length} hold ${Math.round(topShare)}% of everything you've lost.`;
  }
  return { top, total, sample, takeaway };
}

// ---------------------------------------------------------------------------
// Performance by assignment type

export interface TypeRow {
  type: AssignmentType;
  label: string;
  /** Average score on this kind of work, across all courses. */
  avg: number;
  count: number;
  /** Points of final grade lost on this kind of work, across all courses. */
  lost: number;
  /** Share of all lost points that sit in this type, 0 to 100. */
  lostShare: number;
}

export interface PerformanceByType {
  rows: TypeRow[];
  takeaway: string | null;
  sample: number;
}

export function performanceByType(courses: readonly StatsCourse[], ctx: ScoredItemContext): PerformanceByType {
  const scores = new Map<AssignmentType, number[]>();
  for (const c of courses) {
    for (const s of scoredItems(c, ctx) as ScoredItem[]) {
      if (s.isExtraCredit) continue;
      scores.set(s.type, [...(scores.get(s.type) ?? []), s.percent]);
    }
  }
  const lostByType = new Map<AssignmentType, number>();
  for (const c of courses) {
    for (const item of lostItems(c, ctx)) lostByType.set(item.type, (lostByType.get(item.type) ?? 0) + item.lost);
  }
  const totalLost = [...lostByType.values()].reduce((s, v) => s + v, 0);

  const rows: TypeRow[] = ASSIGNMENT_TYPES.flatMap((type) => {
    const list = scores.get(type);
    if (!list || list.length === 0) return [];
    const lost = lostByType.get(type) ?? 0;
    return [
      {
        type,
        label: ASSIGNMENT_TYPE_LABEL[type],
        avg: mean(list)!,
        count: list.length,
        lost,
        lostShare: totalLost > 0 ? (lost / totalLost) * 100 : 0,
      },
    ];
  });

  const sample = rows.reduce((s, r) => s + r.count, 0);
  let takeaway: string | null = null;
  const leakiest = [...rows].sort((a, b) => b.lost - a.lost)[0];
  if (leakiest && totalLost > 0) {
    const weakest = [...rows].sort((a, b) => a.avg - b.avg)[0];
    const share = Math.round(leakiest.lostShare);
    takeaway =
      weakest.type === leakiest.type || rows.length < 2
        ? `The biggest share of your lost points (${share}%) is in ${leakiest.label.toLowerCase()}, which is also where your average is lowest (${Math.round(leakiest.avg)}%).`
        : `The biggest share of your lost points (${share}%) is in ${leakiest.label.toLowerCase()}, though your lowest average (${Math.round(weakest.avg)}%) is in ${weakest.label.toLowerCase()}.`;
  }
  return { rows, takeaway, sample };
}
