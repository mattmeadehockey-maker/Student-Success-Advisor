/**
 * Section 5, "What to do next": where effort pays off, and what a different result would do to the GPA.
 *
 * - Focus ranking: for each course, what the next letter takes and whether that is realistic given how the
 *   student has been scoring. Required averages come from the grade engine (requiredAverage).
 * - Safety nets: what a drop-lowest rule means for the next score (dropNotes from the engine).
 * - Possible GPA gain / loss: the semester GPA if a course finished one letter higher or one letter lower.
 * - GPA path: the term GPA needed to reach a target cumulative GPA. Plain arithmetic on two typed numbers.
 */

import { confidenceFor } from "@/shared/stats/confidence";
import { computeGpa, pointsFor, type GradeScaleRow, type PriorGpa } from "@/shared/gpa";
import {
  currentGrade,
  dropNotes,
  isPassTarget,
  itemShareOfFinal,
  minPercentFor,
  passingPercentFor,
  remainingItems,
  requiredAverage,
} from "@/shared/grades";
import { inOrder, letterGap } from "@/features/home/lib/standing";
import type { StatsCourse } from "@/shared/stats/types";
import {
  DEFAULT_GRADE_SCALE,
  KEEP_SAFE_MARGIN,
  RECENT_WINDOW,
  STRETCH_MARGIN,
  WITHIN_REACH_MARGIN,
} from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext, scoredItems } from "@/shared/stats/scored-items";
import { toGpaCourse } from "@/shared/stats/gpa-course";

const points = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

// ---------------------------------------------------------------------------
// Focus ranking

export type Realism = "within" | "stretch" | "unlikely" | "safe";

/** How safe the current letter (or the pass) is: "locked" cannot be lost; the rest compare what it takes with recent scores. */
export type KeepStatus = "locked" | "safe" | "watch" | "at-risk";

export function keepStatusOf(needed: number | null, recent: number | null): KeepStatus {
  if (needed === null || needed <= 0) return "locked";
  if (recent === null || needed > 100) return "at-risk";
  if (needed <= recent - KEEP_SAFE_MARGIN) return "safe";
  if (needed <= recent + WITHIN_REACH_MARGIN) return "watch";
  return "at-risk";
}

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
  /**
   * The lowest average on the remaining work that still finishes at the current letter (or a pass, for a
   * Pass / Fail course). Null when there is nothing to lose or no work left.
   */
  keepNeeded: number | null;
  /** How safe that is given recent scores; null when there is nothing to keep. */
  keepStatus: KeepStatus | null;
  /** A Pass / Fail course: no letters, only the passing line. */
  passFail: boolean;
  /** The passing percent of a Pass / Fail course. */
  passLine: number | null;
  /** The letter below the current one, and the points of cushion above its cutoff. */
  lowerLetter: string | null;
  cushion: number | null;
  /** The student's last scores in the categories still to come, weighted by how much of each is left. */
  recent: number | null;
  /** Null when there is no work left to change the grade. */
  realism: Realism | null;
  /** Semester GPA gained by finishing one letter higher; null with no credits or no letter above. */
  gain: number | null;
  /** Semester GPA lost (a negative number) by finishing one letter lower; null with no credits or no letter below. */
  loss: number | null;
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
    const input = course.input;
    const scale = input.scale ?? [...DEFAULT_GRADE_SCALE];
    const current = currentGrade(input);
    if (current.percent === null) continue;
    const gap = letterGap(current.percent, scale);
    if (!gap.letter) continue;

    const passFail = isPassTarget(course.targetGrade);
    const remaining = remainingItems(input);
    const recent = recentOnRemaining(course, ctx) ?? current.percent;
    let needed: number | null = null;
    let keepNeeded: number | null = null;
    let realism: Realism | null = null;
    let keepStatus: KeepStatus | null = null;
    let passLine: number | null = null;

    if (passFail) {
      // Only the passing line matters: what the rest of the work has to average to stay above it.
      passLine = passingPercentFor(scale, course.passingPercent);
      if (remaining.length > 0) {
        keepNeeded = requiredAverage(input, passLine).requiredPercent;
        keepStatus = keepStatusOf(keepNeeded, recent);
        realism = keepStatus === "locked" ? "safe" : realismOf(keepNeeded, recent);
      } else if (current.percent >= passLine) {
        keepStatus = "locked";
      }
    } else {
      if (gap.nextLetter) {
        if (remaining.length > 0) {
          needed = requiredAverage(input, minPercentFor(gap.nextLetter, scale)!).requiredPercent;
          realism = realismOf(needed, recent);
        }
      } else {
        realism = "safe";
      }
      // Keeping the current letter: the lowest average on the rest that holds its cutoff.
      if (gap.lowerLetter && remaining.length > 0) {
        keepNeeded = requiredAverage(input, minPercentFor(gap.letter, scale)!).requiredPercent;
        keepStatus = keepStatusOf(keepNeeded, recent);
      }
    }

    // Semester GPA if this course finishes one letter higher, or one letter lower.
    let gain: number | null = null;
    let loss: number | null = null;
    // A finished course's final grade is on the transcript: no letter up or down is left to win or lose.
    const counted =
      !passFail && !course.final && base.gpa !== null && !base.skipped.some((s) => s.id === course.id);
    const withLetter = (letter: string) =>
      computeGpa(
        gpaCourses.map((g) => (g.id === course.id ? { ...g, letter } : g)),
        scaleRows,
      ).gpa;
    if (counted && gap.nextLetter && pointsFor(scaleRows, gap.nextLetter) !== null) {
      const better = withLetter(gap.nextLetter);
      if (better !== null) gain = better - base.gpa!;
    }
    if (counted && gap.lowerLetter && pointsFor(scaleRows, gap.lowerLetter) !== null) {
      const worse = withLetter(gap.lowerLetter);
      if (worse !== null) loss = worse - base.gpa!;
    }

    rows.push({
      courseId: course.id,
      code: course.code,
      name: course.name,
      color: course.color,
      letter: gap.letter,
      percent: current.percent,
      nextLetter: passFail ? null : gap.nextLetter,
      gapToNext: passFail ? null : gap.gapToNext,
      needed,
      keepNeeded,
      keepStatus,
      passFail,
      passLine,
      lowerLetter: passFail ? null : gap.lowerLetter,
      cushion: passFail ? current.percent - passLine! : gap.cushion,
      recent,
      realism,
      gain,
      loss,
      scores: scoredItems(course, ctx).length,
    });
  }

  rows.sort(
    (a, b) =>
      Number(a.passFail) - Number(b.passFail) ||
      (a.realism === null ? 9 : REALISM_ORDER[a.realism]) - (b.realism === null ? 9 : REALISM_ORDER[b.realism]) ||
      (b.gain ?? -1) - (a.gain ?? -1) ||
      a.code.localeCompare(b.code),
  );

  let takeaway: string | null = null;
  const letterRows = rows.filter((r) => !r.passFail);
  const first = letterRows[0];
  if (first?.realism === "within" && first.nextLetter) {
    takeaway = `${first.code} is your best bet: ${first.nextLetter} needs ${points(first.needed!)}% on the rest, and you've been scoring about ${points(first.recent!)}%.`;
  } else if (first?.realism === "stretch" && first.nextLetter) {
    takeaway = `Nothing is a sure bet. ${first.code} is the closest: ${first.nextLetter} needs ${points(first.needed!)}%, above your recent ${points(first.recent!)}%.`;
  } else if (letterRows.length > 0 && letterRows.every((r) => r.realism === "safe" || r.realism === null)) {
    takeaway = "Every course is at the top letter or has no work left. Protect what you have.";
  } else if (letterRows.length > 0) {
    takeaway = "The next letter is out of reach in most courses, so focus on keeping what you have.";
  }
  return { rows, takeaway, sample: rows.reduce((s, r) => s + r.scores, 0) };
}

/**
 * The one course to work on first: the first course in the ranking within reach of its next letter, else the first
 * within a stretch, that has a next letter and enough scores to say so. The single priority pick: Home's "Do this"
 * card and the Planner's focus list both use it, so they always name the same course.
 */
export function topPriority(ranking: FocusRanking): FocusRow | null {
  for (const realism of ["within", "stretch"] as const) {
    const row = ranking.rows.find((r) => r.realism === realism && r.nextLetter !== null && r.needed !== null);
    // Too few scores to trust the first one of a kind: try the next kind, as the Do this card always has.
    if (row && confidenceFor(row.scores) !== "hidden") return row;
  }
  return null;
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
// Cumulative GPA path

export interface CumulativeBase {
  /** Cumulative GPA today, rounded; null when nothing counts. */
  gpa: number | null;
  credits: number;
  qualityPoints: number;
  /** Where the grades before the app's courses come from: the transcript, the earlier GPA typed in Settings, or nowhere. */
  earlier?: "transcript" | "entered" | null;
}

/**
 * Every course the student has at today's standings (a finished one at its final grade), plus the grades before them:
 * the transcript's history or the hand-entered earlier GPA.
 */
export function cumulativeBase(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  prior: PriorGpa | null,
  earlier: CumulativeBase["earlier"] = prior ? "entered" : null,
): CumulativeBase {
  const r = computeGpa(courses.map(toGpaCourse), scaleRows, prior);
  return { gpa: r.gpa, credits: r.credits, qualityPoints: r.qualityPoints, earlier };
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

/** The ranking without Pass / Fail rows, for advice that talks about letters. */
export function lettersOnly(ranking: FocusRanking): FocusRanking {
  return { ...ranking, rows: ranking.rows.filter((r) => !r.passFail) };
}
