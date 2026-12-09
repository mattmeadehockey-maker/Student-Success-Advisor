/**
 * Section 1, "Where you stand": is your grade telling the truth?
 *
 * One row per course. The grade itself comes from the grade engine; what this adds is how much of
 * the course that grade is built on, what is still unposted or waiting on a grade, how close the
 * next letter is, and whether recent scores are heading up or down. The weight of each piece of
 * work comes from the engine's itemShareOfFinal, so nothing here re-derives how a course is weighted.
 */

import {
  courseStanding,
  currentGrade,
  isPassTarget,
  isUngraded,
  itemShareOfFinal,
  letterFor,
  passingPercentFor,
  requiredAverage,
  targetPercentFor,
  UNCATEGORIZED_ID,
  workingTarget,
  type CourseStanding,
  type GradeScaleEntry,
} from "@/shared/grades";
import { courseFullName } from "@/shared/lib/course-name";
import { kindOfWork, type WorkKind } from "@/shared/stats/kind-of-work";
import type { ScoredItem, StatsCourse } from "@/shared/stats/types";
import {
  ALL_GRADED_PERCENT,
  CONFIDENCE_THRESHOLDS,
  CONSISTENCY_CUTOFF,
  DEFAULT_GRADE_SCALE,
  MOMENTUM_MARGIN,
  MOMENTUM_WINDOW,
  MOSTLY_GRADED_PERCENT,
} from "@/shared/config";
import { mean, stdev } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext } from "@/shared/stats/scored-items";

export type Momentum = "rising" | "flat" | "slipping";
export type Consistency = "steady" | "up-and-down";

export interface StandingRow {
  courseId: string;
  code: string;
  name: string;
  color: string;
  /** The course's current grade (0–100), or null before anything is graded. */
  percent: number | null;
  letter: string | null;
  standing: CourseStanding;
  /** Share of the course's final-grade weight that has a grade in (0–100). */
  gradedShare: number;
  /** Share of the final-grade weight that is submitted but not graded yet (0–100). */
  pendingShare: number;
  /** Categories that carry weight but have nothing graded yet, biggest first. `share` is % of the final grade. */
  unposted: { name: string; share: number }[];
  /** A Pass / Fail course: no next letter, and the cushion is measured from the passing line. */
  passFail: boolean;
  nextLetter: string | null;
  /** Points to the next letter up, or null at the top letter (and for a Pass / Fail course). */
  gapToNext: number | null;
  /** Points above the line for dropping a letter (or failing, for Pass / Fail), or null when it can't drop. */
  cushion: number | null;
  /** The letter you would drop to. */
  lowerLetter: string | null;
  /** Null with fewer than 5 scores to compare. */
  momentum: { kind: Momentum; recent: number; average: number } | null;
  /** Null with fewer than 5 scores to compare. */
  consistency: { kind: Consistency; sd: number } | null;
  /** The scores momentum and consistency came from. */
  scoreCount: number;
}

export interface StandingResult {
  rows: StandingRow[];
  /** Across every course with graded-able work; null with none. */
  total: { gradedShare: number; pendingShare: number } | null;
  /** What is left, by kind of work, as a share of all final grades (0–100), biggest first. */
  remainingByKind: { type: WorkKind; share: number }[];
  takeaway: string | null;
}

// ---------------------------------------------------------------------------
// How much of the course is graded

interface Progress {
  gradedShare: number;
  pendingShare: number;
  unposted: { name: string; share: number }[];
  /** Per category: the share of the final grade still to come, for the "what's left" tally. */
  remaining: { name: string; share: number }[];
}

/**
 * Each category's weight is split between its kept items. A category with graded items counts for
 * the fraction of its kept items that are graded; the item the course drops is left out of that
 * fraction, so dropping a quiz doesn't make the category look less finished.
 */
function progressOf(course: StatsCourse): Progress | null {
  const input = course.input;
  const dropped = new Set(currentGrade(input).categories.flatMap((c) => c.droppedItemIds));
  const names = new Map(input.categories.map((c) => [c.id, c.name]));

  const byCategory = new Map<
    string,
    { name: string; weight: number; keptTotal: number; keptGraded: number; keptPending: number }
  >();
  for (const item of input.items) {
    const share = itemShareOfFinal(input, item.id);
    if (share <= 0) continue; // excused, extra credit, or a category with no weight
    const id = item.categoryId && names.has(item.categoryId) ? item.categoryId : UNCATEGORIZED_ID;
    const cat = byCategory.get(id) ?? {
      name: names.get(id) ?? "Uncategorized",
      weight: 0,
      keptTotal: 0,
      keptGraded: 0,
      keptPending: 0,
    };
    cat.weight += share;
    if (!dropped.has(item.id)) {
      cat.keptTotal += share;
      if (!isUngraded(item)) cat.keptGraded += share;
      else if (item.status === "submitted") cat.keptPending += share;
    }
    byCategory.set(id, cat);
  }

  const cats = [...byCategory.values()].filter((c) => c.weight > 0);
  const total = cats.reduce((s, c) => s + c.weight, 0);
  if (total <= 0) return null;

  let graded = 0;
  let pending = 0;
  const unposted: Progress["unposted"] = [];
  const remaining: Progress["remaining"] = [];
  for (const c of cats) {
    const fraction = c.keptTotal > 0 ? c.keptGraded / c.keptTotal : 0;
    const pendingFraction = c.keptTotal > 0 ? c.keptPending / c.keptTotal : 0;
    graded += c.weight * fraction;
    pending += c.weight * pendingFraction;
    remaining.push({ name: c.name, share: ((c.weight * (1 - fraction)) / total) * 100 });
    if (c.keptGraded === 0) unposted.push({ name: c.name, share: (c.weight / total) * 100 });
  }
  return {
    gradedShare: (graded / total) * 100,
    pendingShare: (pending / total) * 100,
    unposted: unposted.sort((a, b) => b.share - a.share),
    remaining,
  };
}

// ---------------------------------------------------------------------------
// Next letter and cushion

export interface LetterGap {
  letter: string | null;
  nextLetter: string | null;
  gapToNext: number | null;
  cushion: number | null;
  lowerLetter: string | null;
}

const EMPTY_GAP: LetterGap = { letter: null, nextLetter: null, gapToNext: null, cushion: null, lowerLetter: null };

/** Where a grade sits between its letter's cutoff and the next letter up. */
export function letterGap(percent: number | null, scale: readonly GradeScaleEntry[]): LetterGap {
  if (percent === null || !Number.isFinite(percent)) return EMPTY_GAP;
  const rounded = Math.round(percent * 100) / 100;
  const ascending = [...scale].sort((a, b) => a.minPercent - b.minPercent);
  const here = [...ascending].reverse().find((e) => rounded >= e.minPercent);
  if (!here) return EMPTY_GAP;
  const next = ascending.find((e) => e.minPercent > rounded);
  const below = [...ascending].reverse().find((e) => e.minPercent < here.minPercent);
  return {
    letter: here.letter,
    nextLetter: next?.letter ?? null,
    gapToNext: next ? next.minPercent - rounded : null,
    cushion: below ? rounded - here.minPercent : null,
    lowerLetter: below?.letter ?? null,
  };
}

// ---------------------------------------------------------------------------
// Momentum and consistency

/** The scores in the order they were posted (or due), oldest first. Extra credit is left out. */
export function inOrder(items: readonly ScoredItem[]): ScoredItem[] {
  const when = (s: ScoredItem) => (s.gradedAt ?? s.dueAt)?.getTime() ?? 0;
  return items.filter((s) => !s.isExtraCredit).sort((a, b) => when(a) - when(b) || a.title.localeCompare(b.title));
}

/** The latest scores against the course's average: Rising, Flat or Slipping. Null with too few scores. */
export function momentumOf(percentsOldestFirst: readonly number[]): StandingRow["momentum"] {
  if (percentsOldestFirst.length < CONFIDENCE_THRESHOLDS.low) return null;
  const recent = mean(percentsOldestFirst.slice(-MOMENTUM_WINDOW))!;
  const average = mean(percentsOldestFirst)!;
  const diff = recent - average;
  const kind: Momentum = diff >= MOMENTUM_MARGIN ? "rising" : diff <= -MOMENTUM_MARGIN ? "slipping" : "flat";
  return { kind, recent, average };
}

/** Steady or Up-and-down, from how widely a course's scores spread. Null with too few scores. */
export function consistencyOf(percents: readonly number[]): StandingRow["consistency"] {
  if (percents.length < CONFIDENCE_THRESHOLDS.low) return null;
  const sd = stdev(percents)!;
  return { kind: sd > CONSISTENCY_CUTOFF ? "up-and-down" : "steady", sd };
}

// ---------------------------------------------------------------------------
// The takeaway

const TYPE_PHRASE: Record<WorkKind, { noun: string; verb: string }> = {
  exam: { noun: "exams", verb: "make up" },
  quiz: { noun: "quizzes", verb: "make up" },
  homework: { noun: "homework", verb: "makes up" },
  project: { noun: "projects", verb: "make up" },
  participation: { noun: "participation", verb: "makes up" },
  other: { noun: "other work", verb: "makes up" },
};

/** One plain sentence: how much of your grade is in, and what most of the rest is. */
export function standingTakeaway(gradedShare: number, remaining: readonly { type: WorkKind; share: number }[]) {
  const percent = Math.round(gradedShare);
  if (gradedShare >= ALL_GRADED_PERCENT) return "All of your grades are in.";
  const top = [...remaining].sort((a, b) => b.share - a.share)[0];
  if (gradedShare >= MOSTLY_GRADED_PERCENT || !top || top.share <= 0)
    return `${percent}% of your grades are in, so little is left to change.`;
  const { noun, verb } = TYPE_PHRASE[top.type];
  const most = top.share >= (100 - gradedShare) / 2;
  return most
    ? `Only ${percent}% of your grades are in, and ${noun} ${verb} most of what's left.`
    : `Only ${percent}% of your grades are in, and ${noun} ${verb} the biggest piece of what's left.`;
}

// ---------------------------------------------------------------------------

export function computeStanding(courses: readonly StatsCourse[], ctx: ScoredItemContext): StandingResult {
  const rows: StandingRow[] = [];
  const counted: Progress[] = [];
  const remainingByKind = new Map<WorkKind, number>();

  for (const course of courses) {
    const input = course.input;
    const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
    const current = currentGrade(input);
    const goal = workingTarget(course.targetGrade, scale[0]?.letter);
    const passFail = isPassTarget(goal);
    const targetPercent = targetPercentFor(goal, scale, course.passingPercent);
    const standing = courseStanding(current.percent, requiredAverage(input, targetPercent));

    const progress = progressOf(course);
    if (progress) {
      counted.push(progress);
      for (const r of progress.remaining) {
        const type = kindOfWork(r.name);
        remainingByKind.set(type, (remainingByKind.get(type) ?? 0) + r.share);
      }
    }

    let gap = letterGap(current.percent, scale);
    if (passFail) {
      const line = passingPercentFor(scale, course.passingPercent);
      gap = {
        ...gap,
        nextLetter: null,
        gapToNext: null,
        lowerLetter: null,
        cushion: current.percent === null ? null : current.percent - line,
      };
    }

    const scores = inOrder(insightItems(course, ctx)).map((s) => s.percent);
    rows.push({
      courseId: course.id,
      code: course.code,
      name: courseFullName(course),
      color: course.color,
      percent: current.percent,
      letter: letterFor(current.percent, scale),
      standing,
      gradedShare: progress?.gradedShare ?? 0,
      pendingShare: progress?.pendingShare ?? 0,
      unposted: progress?.unposted ?? [],
      passFail,
      nextLetter: gap.nextLetter,
      gapToNext: gap.gapToNext,
      cushion: gap.cushion,
      lowerLetter: gap.lowerLetter,
      momentum: momentumOf(scores),
      consistency: consistencyOf(scores),
      scoreCount: scores.length,
    });
  }

  const n = counted.length;
  const total =
    n === 0
      ? null
      : {
          gradedShare: counted.reduce((s, c) => s + c.gradedShare, 0) / n,
          pendingShare: counted.reduce((s, c) => s + c.pendingShare, 0) / n,
        };
  const remaining = [...remainingByKind]
    .map(([type, sum]) => ({ type, share: sum / Math.max(n, 1) }))
    .sort((a, b) => b.share - a.share);

  return {
    rows,
    total,
    remainingByKind: remaining,
    takeaway: total ? standingTakeaway(total.gradedShare, remaining) : null,
  };
}
