/**
 * Section 5, "What to do next": where effort pays off, and what a different result would do to the GPA.
 *
 * - Focus ranking: for each course, what the next letter takes and whether that is realistic given how the
 *   student has been scoring. Required averages come from the grade engine (requiredAverage).
 * - Safety nets: what a drop-lowest rule means for the next score (dropNotes from the engine).
 * - GPA sensitivity: the semester GPA if each course finished a letter lower or higher (computeGpa).
 * - GPA path: the term GPA needed to reach a target cumulative GPA. Plain arithmetic on two typed numbers.
 */

import { computeGpa, pointsFor, type GradeScaleRow, type PriorGpa } from "@/lib/gpa";
import {
  DEFAULT_GRADE_SCALE,
  currentGrade,
  dropNotes,
  isPassTarget,
  itemShareOfFinal,
  minPercentFor,
  remainingItems,
  requiredAverage,
} from "@/lib/grades";
import { insightItems, mean, scoredItems, toGpaCourse, type ScoredItemContext } from "./shared";
import { inOrder, letterGap } from "./standing";
import type { StatsCourse } from "./types";

const points = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** Needed average at or below the recent average plus this is "Within reach". */
export const WITHIN_REACH_MARGIN = 2;
/** ... and up to this is a "Stretch"; above it, "Unlikely". */
export const STRETCH_MARGIN = 6;
/** The recent average is the last this many scores in each category still to come. */
export const RECENT_WINDOW = 3;

// ---------------------------------------------------------------------------
// Focus ranking

export type Realism = "within" | "stretch" | "unlikely" | "safe";

export const REALISM_ORDER: Record<Realism, number> = { within: 0, stretch: 1, unlikely: 2, safe: 3 };

export interface FocusRow {
  courseId: string;
  code: string;
  name: string;
  color: string;
  letter: string;
  percent: number;
  /** The letter above; null when already at the top of the scale. */
  nextLetter: string | null;
  gapToNext: number | null;
  /** Average needed on all remaining work to finish at the next letter (above 100 = out of reach); null when none is left. */
  needed: number | null;
  /** At the top letter: the average needed on the remaining work to keep it. */
  keepNeeded: number | null;
  /** The student's last scores in the categories still to come, weighted by how much of each is left. */
  recent: number | null;
  /** Null when there is no work left to change the grade. */
  realism: Realism | null;
  /** Semester GPA gained by finishing one letter higher; null with no credits or no letter above. */
  gain: number | null;
  /** Graded scores behind this course's numbers. */
  scores: number;
}

export interface FocusRanking {
  rows: FocusRow[];
  takeaway: string | null;
  sample: number;
}

/** The student's recent average on the kinds of work still to come in a course. */
export function recentOnRemaining(course: StatsCourse, ctx: ScoredItemContext): number | null {
  const scores = inOrder(insightItems(course, ctx));
  if (scores.length === 0) return null;
  const last = (list: readonly { percent: number }[]) => mean(list.slice(-RECENT_WINDOW).map((s) => s.percent));
  const overall = last(scores);

  const category = new Map(course.items.map((i) => [i.id, i.categoryName]));
  const weight = new Map<string, number>();
  for (const item of remainingItems(course.input)) {
    const name = category.get(item.id) ?? "Uncategorized";
    weight.set(name, (weight.get(name) ?? 0) + itemShareOfFinal(course.input, item.id));
  }
  const total = [...weight.values()].reduce((s, w) => s + w, 0);
  if (total <= 0) return overall;
  let sum = 0;
  for (const [name, w] of weight) {
    const mine = last(scores.filter((s) => s.categoryName === name));
    sum += w * (mine ?? overall!);
  }
  return sum / total;
}

export function realismOf(needed: number | null, recent: number | null): Realism {
  if (needed === null || needed > 100 || recent === null) return "unlikely";
  if (needed <= recent + WITHIN_REACH_MARGIN) return "within";
  if (needed <= recent + STRETCH_MARGIN) return "stretch";
  return "unlikely";
}

export function focusRanking(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  ctx: ScoredItemContext,
): FocusRanking {
  const gpaCourses = courses.map(toGpaCourse);
  const base = computeGpa(gpaCourses, scaleRows);

  const rows: FocusRow[] = [];
  for (const course of courses) {
    if (isPassTarget(course.targetGrade)) continue;
    const input = course.input;
    const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
    const current = currentGrade(input);
    if (current.percent === null) continue;
    const gap = letterGap(current.percent, scale);
    if (!gap.letter) continue;

    const remaining = remainingItems(input);
    const recent = recentOnRemaining(course, ctx) ?? current.percent;
    let needed: number | null = null;
    let keepNeeded: number | null = null;
    let realism: Realism | null = null;

    if (gap.nextLetter) {
      if (remaining.length > 0) {
        needed = requiredAverage(input, minPercentFor(gap.nextLetter, scale)!).requiredPercent;
        realism = realismOf(needed, recent);
      }
    } else {
      realism = "safe";
      if (remaining.length > 0) keepNeeded = requiredAverage(input, minPercentFor(gap.letter, scale)!).requiredPercent;
    }

    // Semester GPA if this course finishes the next letter up.
    let gain: number | null = null;
    const nextPoints = gap.nextLetter ? pointsFor(scaleRows, gap.nextLetter) : null;
    if (nextPoints !== null && base.gpa !== null && !base.skipped.some((s) => s.id === course.id)) {
      const better = computeGpa(
        gpaCourses.map((g) => (g.id === course.id ? { ...g, letter: gap.nextLetter } : g)),
        scaleRows,
      );
      if (better.gpa !== null) gain = better.gpa - base.gpa;
    }

    rows.push({
      courseId: course.id,
      code: course.code,
      name: course.name,
      color: course.color,
      letter: gap.letter,
      percent: current.percent,
      nextLetter: gap.nextLetter,
      gapToNext: gap.gapToNext,
      needed,
      keepNeeded,
      recent,
      realism,
      gain,
      scores: scoredItems(course, ctx).length,
    });
  }

  rows.sort(
    (a, b) =>
      (a.realism === null ? 9 : REALISM_ORDER[a.realism]) - (b.realism === null ? 9 : REALISM_ORDER[b.realism]) ||
      (b.gain ?? -1) - (a.gain ?? -1) ||
      a.code.localeCompare(b.code),
  );

  let takeaway: string | null = null;
  const first = rows[0];
  if (first?.realism === "within" && first.nextLetter) {
    takeaway = `${first.code} is your best bet: ${first.nextLetter} needs ${points(first.needed!)}% on the rest, and you've been scoring about ${points(first.recent!)}%.`;
  } else if (first?.realism === "stretch" && first.nextLetter) {
    takeaway = `Nothing is a sure bet. ${first.code} is the closest: ${first.nextLetter} needs ${points(first.needed!)}%, above your recent ${points(first.recent!)}%.`;
  } else if (rows.length > 0 && rows.every((r) => r.realism === "safe" || r.realism === null)) {
    takeaway = "Every course is at the top letter or has no work left. Protect what you have.";
  } else if (rows.length > 0) {
    takeaway = "The next letter is out of reach in most courses, so focus on keeping what you have.";
  }
  return { rows, takeaway, sample: rows.reduce((s, r) => s + r.scores, 0) };
}

// ---------------------------------------------------------------------------
// Safety nets (drop-lowest)

export interface SafetyNet {
  courseId: string;
  code: string;
  color: string;
  categoryName: string;
  dropped: { title: string; percent: number }[];
  /** The highest dropped score: a lower score on the next item counts the same as this one. */
  floor: number;
  next: { title: string } | null;
  message: string;
}

export interface SafetyNets {
  nets: SafetyNet[];
  takeaway: string | null;
  sample: number;
}

const listOf = (titles: string[]) =>
  titles.length <= 1 ? (titles[0] ?? "") : `${titles.slice(0, -1).join(", ")} and ${titles[titles.length - 1]}`;

export function safetyNets(courses: readonly StatsCourse[], ctx: ScoredItemContext): SafetyNets {
  const nets: SafetyNet[] = [];
  let sample = 0;
  for (const course of courses) {
    const notes = dropNotes(course.input).filter((n) => n.dropped.length > 0);
    if (notes.length === 0) continue;
    sample += scoredItems(course, ctx).length;
    const info = new Map(course.items.map((i) => [i.id, i]));
    const remaining = new Set(remainingItems(course.input).map((i) => i.id));
    for (const note of notes) {
      const dropped = note.dropped.map((d) => ({
        title: info.get(d.itemId)?.title ?? "An assignment",
        percent: d.percent ?? 0,
      }));
      const floor = Math.max(...dropped.map((d) => d.percent));
      const upcoming = course.items
        .filter((i) => remaining.has(i.id) && i.categoryId === note.categoryId)
        .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity));
      const next = upcoming[0] ? { title: upcoming[0].title } : null;
      const names = listOf(dropped.map((d) => `${d.title} (${Math.round(d.percent)}%)`));
      const verb = dropped.length === 1 ? "is" : "are";
      let message: string;
      if (!next) {
        message = `${names} ${verb} being dropped, and no ${note.categoryName} work is left, so that stays locked in.`;
      } else if (floor < 0.5) {
        message = `${names} ${verb} being dropped, so a bad score on ${next.title} can't cost you more than that.`;
      } else {
        message = `${names} ${verb} being dropped. On ${next.title}, a score below ${Math.round(floor)}% counts the same as ${Math.round(floor)}%, because your lowest is dropped either way.`;
      }
      nets.push({
        courseId: course.id,
        code: course.code,
        color: course.color,
        categoryName: note.categoryName,
        dropped,
        floor,
        next,
        message,
      });
    }
  }
  const open = nets.filter((n) => n.next);
  const takeaway =
    nets.length === 0
      ? null
      : open.length > 0
        ? `${open.length} upcoming ${open.length === 1 ? "score has" : "scores have"} a floor: ${open[0].code} ${open[0].next!.title} can't count worse than ${Math.round(open[0].floor)}%.`
        : "Your drop rules are already used up on the work that's left.";
  return { nets, takeaway, sample };
}

// ---------------------------------------------------------------------------
// GPA sensitivity

export interface SensitivityStep {
  letter: string;
  /** The semester GPA if the course finishes at this letter. */
  gpa: number;
  /** Change from the GPA now. */
  delta: number;
}

export interface SensitivityRow {
  courseId: string;
  code: string;
  name: string;
  color: string;
  credits: number;
  letter: string;
  lower: SensitivityStep | null;
  higher: SensitivityStep | null;
}

export interface Sensitivity {
  gpa: number | null;
  rows: SensitivityRow[];
  takeaway: string | null;
  sample: number;
}

export function gpaSensitivity(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  ctx: ScoredItemContext,
): Sensitivity {
  const gpaCourses = courses.map(toGpaCourse);
  const base = computeGpa(gpaCourses, scaleRows);
  if (base.gpa === null) return { gpa: null, rows: [], takeaway: null, sample: 0 };
  const skipped = new Set(base.skipped.map((s) => s.id));
  // The letters from the top of the scale down.
  const ladder = [...scaleRows].sort((a, b) => b.minPercent - a.minPercent).map((r) => r.letter);

  const rows: SensitivityRow[] = [];
  for (const course of courses) {
    const g = gpaCourses.find((x) => x.id === course.id)!;
    if (skipped.has(course.id) || !g.letter) continue;
    const at = ladder.indexOf(g.letter);
    if (at < 0) continue;
    const step = (letter: string | undefined): SensitivityStep | null => {
      if (!letter) return null;
      const result = computeGpa(
        gpaCourses.map((x) => (x.id === course.id ? { ...x, letter } : x)),
        scaleRows,
      );
      return result.gpa === null ? null : { letter, gpa: result.gpa, delta: result.gpa - base.gpa! };
    };
    rows.push({
      courseId: course.id,
      code: course.code,
      name: course.name,
      color: course.color,
      credits: course.gradedCredits!,
      letter: g.letter,
      lower: step(ladder[at + 1]),
      higher: step(ladder[at - 1]),
    });
  }
  rows.sort((a, b) => b.credits - a.credits || a.code.localeCompare(b.code));

  const biggest = rows.find((r) => r.higher) ?? rows[0];
  let takeaway: string | null = null;
  if (biggest) {
    const swing = biggest.higher ? biggest.higher.delta : biggest.lower ? -biggest.lower.delta : 0;
    takeaway = `${biggest.code} moves your GPA the most: one letter is worth ${Math.abs(swing).toFixed(2)} (${biggest.credits} credits).`;
  }
  return { gpa: base.gpa, rows, takeaway, sample: courses.reduce((s, c) => s + scoredItems(c, ctx).length, 0) };
}

// ---------------------------------------------------------------------------
// Cumulative GPA path

export interface CumulativeBase {
  /** Cumulative GPA today, rounded; null when nothing counts. */
  gpa: number | null;
  credits: number;
  qualityPoints: number;
}

/** Every course the student has, plus their hand-entered earlier GPA, at today's standings. */
export function cumulativeBase(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  prior: PriorGpa | null,
): CumulativeBase {
  const r = computeGpa(courses.map(toGpaCourse), scaleRows, prior);
  return { gpa: r.gpa, credits: r.credits, qualityPoints: r.qualityPoints };
}

export type GpaPath =
  | { status: "invalid"; message: string }
  /** The target is already met with any grades. */
  | { status: "secure"; needed: 0; best: number }
  | { status: "reachable"; needed: number; best: number }
  | { status: "out-of-reach"; needed: number; best: number };

/**
 * The term GPA needed over `remainingCredits` more credits to finish at `target`. `top` is the most the
 * scale gives (4.00), so a needed GPA above it is out of reach; `best` is the cumulative GPA straight top
 * grades would give.
 */
export function gpaPath(base: CumulativeBase, target: number, remainingCredits: number, top: number): GpaPath {
  if (!Number.isFinite(target) || target < 0 || target > top)
    return { status: "invalid", message: `Enter a target between 0 and ${top.toFixed(2)}.` };
  if (!Number.isInteger(remainingCredits) || remainingCredits < 1 || remainingCredits > 200)
    return { status: "invalid", message: "Enter the credits you still plan to take, from 1 to 200." };

  const total = base.credits + remainingCredits;
  const needed = (target * total - base.qualityPoints) / remainingCredits;
  const best = (base.qualityPoints + top * remainingCredits) / total;
  if (needed <= 0) return { status: "secure", needed: 0, best };
  if (needed > top + 1e-9) return { status: "out-of-reach", needed, best };
  return { status: "reachable", needed, best };
}
