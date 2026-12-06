/**
 * The Overview's two forward-looking boxes.
 *
 * - stillWorthMost: the biggest pieces of work still to come, across every class, by their share of that class's
 *   final grade.
 * - whereHeaded: the letter each class finishes at if the rest of the work scores like the student's recent work
 *   in the same categories, and the semester GPA that would give.
 */

import { computeGpa, type GradeScaleRow } from "@/shared/gpa";
import {
  currentGrade,
  isPassTarget,
  itemShareOfFinal,
  letterFor,
  passingPercentFor,
  remainingItems,
  whatIf,
  type ScoreOverrides,
} from "@/shared/grades";
import { recentOnRemaining } from "./next";
import type { StatsCourse } from "@/shared/stats/types";
import { DEFAULT_GRADE_SCALE, OUTLOOK_MIN_SHARE } from "@/shared/config";
import { type ScoredItemContext, scoredItems } from "@/shared/stats/scored-items";
import { toGpaCourse } from "@/shared/stats/gpa-course";

const pctText = (n: number) => `${Math.round(n)}%`;

// ---------------------------------------------------------------------------
// What's still worth the most

export interface WorthItem {
  courseId: string;
  code: string;
  color: string;
  title: string;
  categoryName: string;
  /** Share of the class's final grade, 0–100. */
  share: number;
  dueAt: Date | null;
  /** Past its due date and still ungraded: handed in and waiting, or missing. */
  waiting: boolean;
}

export interface WorthMost {
  items: WorthItem[];
  takeaway: string | null;
  sample: number;
}

export function stillWorthMost(
  courses: readonly StatsCourse[],
  ctx: ScoredItemContext,
  now: Date,
  limit = 6,
): WorthMost {
  const all: WorthItem[] = [];
  for (const course of courses) {
    const info = new Map(course.items.map((i) => [i.id, i]));
    for (const item of remainingItems(course.input)) {
      const share = itemShareOfFinal(course.input, item.id);
      if (share < OUTLOOK_MIN_SHARE) continue;
      const meta = info.get(item.id);
      if (!meta) continue;
      all.push({
        courseId: course.id,
        code: course.code,
        color: course.color,
        title: meta.title,
        categoryName: meta.categoryName,
        share,
        dueAt: meta.dueAt,
        waiting: meta.dueAt !== null && meta.dueAt.getTime() < now.getTime(),
      });
    }
  }
  all.sort(
    (a, b) =>
      b.share - a.share ||
      (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity) ||
      a.title.localeCompare(b.title),
  );
  const items = all.slice(0, limit);
  const sample = courses.reduce((s, c) => s + scoredItems(c, ctx).length, 0);
  const top = items[0];
  const takeaway = top
    ? `${top.title} in ${top.code} is worth ${pctText(top.share)} of that course's grade, the most of anything left.`
    : null;
  return { items, takeaway, sample };
}

// ---------------------------------------------------------------------------
// Where you're headed

export interface HeadedRow {
  courseId: string;
  code: string;
  color: string;
  passFail: boolean;
  /** Where the grade stands now. */
  percent: number;
  letter: string | null;
  /** Where it lands if the rest scores like recent work; equal to now when no work is left. */
  projectedPercent: number;
  /** A letter, or "Pass" / "Fail" for a Pass / Fail class. */
  projectedLabel: string;
  /** The average assumed on the rest of the work; null when none is left. */
  assumed: number | null;
  direction: "up" | "down" | "same";
}

export interface WhereHeaded {
  rows: HeadedRow[];
  gpaNow: number | null;
  gpaProjected: number | null;
  takeaway: string | null;
  sample: number;
}

export function whereHeaded(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  ctx: ScoredItemContext,
): WhereHeaded {
  const rows: HeadedRow[] = [];
  const projectedLetters = new Map<string, string | null>();

  for (const course of courses) {
    const input = course.input;
    const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
    const current = currentGrade(input);
    if (current.percent === null) continue;
    const remaining = remainingItems(input);
    const assumed = remaining.length > 0 ? recentOnRemaining(course, ctx) : null;

    let projected = current.percent;
    if (assumed !== null) {
      const overrides: ScoreOverrides = {};
      for (const item of remaining) overrides[item.id] = (assumed / 100) * item.pointsPossible;
      projected = whatIf(input, overrides).final.percent ?? current.percent;
    }

    const passFail = isPassTarget(course.targetGrade);
    const projectedLetter = letterFor(projected, scale);
    projectedLetters.set(course.id, projectedLetter);
    const label = passFail
      ? projected >= passingPercentFor(scale, course.passingPercent)
        ? "Pass"
        : "Fail"
      : (projectedLetter ?? "—");
    // Compared as shown (whole percents), so an arrow never points between two identical numbers.
    const delta = Math.round(projected) - Math.round(current.percent);
    rows.push({
      courseId: course.id,
      code: course.code,
      color: course.color,
      passFail,
      percent: current.percent,
      letter: letterFor(current.percent, scale),
      projectedPercent: projected,
      projectedLabel: label,
      assumed,
      direction: delta === 0 ? "same" : delta > 0 ? "up" : "down",
    });
  }

  const gpaCourses = courses.map(toGpaCourse);
  const now = computeGpa(gpaCourses, scaleRows).gpa;
  // A finished course keeps its final grade from the transcript; only the others can still move.
  const finished = new Set(courses.filter((c) => c.final).map((c) => c.id));
  const later = computeGpa(
    gpaCourses.map((g) =>
      projectedLetters.has(g.id) && !finished.has(g.id) ? { ...g, letter: projectedLetters.get(g.id)! } : g,
    ),
    scaleRows,
  ).gpa;

  let takeaway: string | null = null;
  if (rows.length > 0) {
    const moving = rows.filter((r) => !r.passFail && r.letter !== r.projectedLabel);
    if (now !== null && later !== null) {
      const word = later > now ? "up to" : later < now ? "down to" : "at";
      takeaway = `If your recent scoring continues, your semester GPA ends ${word} ${later.toFixed(2)} (it is ${now.toFixed(2)} now).`;
    } else if (moving.length > 0) {
      takeaway = `${moving.length} ${moving.length === 1 ? "course changes" : "courses change"} letter if your recent scoring continues.`;
    } else {
      takeaway = "Every course finishes at the letter it has now if your recent scoring continues.";
    }
  }
  return {
    rows,
    gpaNow: now,
    gpaProjected: later,
    takeaway,
    sample: courses.reduce((s, c) => s + scoredItems(c, ctx).length, 0),
  };
}
