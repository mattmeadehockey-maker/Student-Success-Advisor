/**
 * Section 8, "Personal records": best score, longest streak of strong scores, and the most improved course.
 *
 * Extra credit is left out (a bonus could break every record), and so is work with no date, since a streak
 * needs an order. Everything reads the shared scored items, so it agrees with the rest of the page.
 */

import type { ScoredItem, StatsCourse } from "@/shared/stats/types";
import { RECORDS_MIN_IMPROVEMENT, RECORDS_MIN_PER_HALF, STREAK_MIN, STRONG_SCORE_PERCENT } from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext } from "@/shared/stats/scored-items";

const round = (n: number) => Math.round(n);
const round1 = (n: number) => Math.round(n * 10) / 10;

interface CourseLookup {
  code: string;
  color: string;
}

export interface BestScore {
  itemId: string;
  courseId: string;
  code: string;
  color: string;
  title: string;
  percent: number;
  earned: number;
  possible: number;
  day: string | null;
}

export interface Streak {
  /** How many scores in a row were at or above the strong line. */
  length: number;
  /** "YYYY-MM-DD" of the first and last score in the run. */
  from: string;
  to: string;
  /** Still going: the run ends at the latest score. */
  ongoing: boolean;
  /** The courses the run passes through, in the order they first appear. */
  codes: string[];
}

export interface MostImproved {
  courseId: string;
  code: string;
  color: string;
  first: number;
  second: number;
  /** second − first, in points. */
  change: number;
  /** Scores behind it. */
  count: number;
}

export interface PersonalRecords {
  best: BestScore | null;
  streak: Streak | null;
  mostImproved: MostImproved | null;
  /** Courses with enough scores to compare halves; 0 means "not enough scores", not "nobody improved". */
  courseComparisons: number;
  /** Graded scores the records read. */
  sample: number;
  takeaway: string | null;
}

/** Regular, dated scores of every course, oldest first (the shared order: day, then title). */
function datedScores(courses: readonly StatsCourse[], ctx: ScoredItemContext) {
  const lookup = new Map<string, CourseLookup>(courses.map((c) => [c.id, { code: c.code, color: c.color }]));
  const items = courses
    .flatMap((c) => insightItems(c, ctx))
    .filter((i): i is ScoredItem & { day: string } => !i.isExtraCredit && i.day !== null)
    .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title));
  return { items, lookup };
}

/** The highest percent; a tie goes to the bigger assignment, then the more recent one. */
export function bestScore(items: readonly (ScoredItem & { day: string })[], lookup: Map<string, CourseLookup>) {
  let best: (ScoredItem & { day: string }) | null = null;
  for (const item of items) {
    if (
      !best ||
      item.percent > best.percent ||
      (item.percent === best.percent && item.possible >= best.possible) // later items win a full tie
    )
      best = item;
  }
  if (!best) return null;
  const course = lookup.get(best.courseId)!;
  return {
    itemId: best.itemId,
    courseId: best.courseId,
    code: course.code,
    color: course.color,
    title: best.title,
    percent: best.percent,
    earned: best.earned,
    possible: best.possible,
    day: best.day,
  } satisfies BestScore;
}

/** The longest run of consecutive scores at or above the strong line; the latest run wins a tie. */
export function longestStreak(
  items: readonly (ScoredItem & { day: string })[],
  lookup: Map<string, CourseLookup>,
): Streak | null {
  let best: { start: number; end: number } | null = null;
  let start = -1;
  for (let i = 0; i <= items.length; i++) {
    const strong = i < items.length && items[i].percent >= STRONG_SCORE_PERCENT;
    if (strong && start < 0) start = i;
    if (!strong && start >= 0) {
      if (!best || i - start >= best.end - best.start + 1) best = { start, end: i - 1 };
      start = -1;
    }
  }
  if (!best) return null;
  const run = items.slice(best.start, best.end + 1);
  if (run.length < STREAK_MIN) return null;
  const codes: string[] = [];
  for (const item of run) {
    const code = lookup.get(item.courseId)!.code;
    if (!codes.includes(code)) codes.push(code);
  }
  return {
    length: run.length,
    from: run[0].day,
    to: run[run.length - 1].day,
    ongoing: best.end === items.length - 1,
    codes,
  };
}

/** The course whose second half of scores beats its first half by the most. */
export function mostImprovedCourse(
  courses: readonly StatsCourse[],
  ctx: ScoredItemContext,
): { best: MostImproved | null; compared: number } {
  let best: MostImproved | null = null;
  let compared = 0;
  for (const course of courses) {
    const items = insightItems(course, ctx)
      .filter((i): i is ScoredItem & { day: string } => !i.isExtraCredit && i.day !== null)
      .sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title));
    const half = Math.floor(items.length / 2);
    if (half < RECORDS_MIN_PER_HALF) continue;
    compared++;
    const first = mean(items.slice(0, half).map((i) => i.percent))!;
    const second = mean(items.slice(half).map((i) => i.percent))!;
    const change = second - first;
    if (change >= RECORDS_MIN_IMPROVEMENT && (!best || change > best.change))
      best = {
        courseId: course.id,
        code: course.code,
        color: course.color,
        first,
        second,
        change,
        count: items.length,
      };
  }
  return { best, compared };
}

export function personalRecords(courses: readonly StatsCourse[], ctx: ScoredItemContext): PersonalRecords {
  const { items, lookup } = datedScores(courses, ctx);
  const best = bestScore(items, lookup);
  const streak = longestStreak(items, lookup);
  const { best: improved, compared } = mostImprovedCourse(courses, ctx);

  const parts: string[] = [];
  if (best) parts.push(`Your best score is ${round(best.percent)}% on ${best.title} (${best.code}).`);
  if (streak)
    parts.push(
      `Your longest streak is ${streak.length} scores of ${STRONG_SCORE_PERCENT}% or better in a row${streak.ongoing ? ", and it's still going" : ""}.`,
    );
  if (improved)
    parts.push(
      `${improved.code} is your most improved course, up ${round1(improved.change)} points since its first half.`,
    );
  return {
    best,
    streak,
    mostImproved: improved,
    courseComparisons: compared,
    sample: items.length,
    takeaway: parts.length > 0 ? parts.join(" ") : null,
  };
}
