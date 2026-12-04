/**
 * Statistics that need what Canvas says about submissions and about the class:
 * - submissionTiming: average score by how early the work was handed in.
 * - realStrengths: per course, the student's average against the class average, with each assignment's spread.
 * - difficultyTrend: how much of the change in the average since the middle of the semester is the class
 *   getting harder, and how much is the student pulling ahead of or falling behind the class.
 *
 * Canvas shows class statistics only when the instructor allows, so every statistic here reports a sample of 0
 * (and the page says "not enough data") when it has nothing to compare. Class numbers are always turned into
 * percents of the assignment's points, so they sit on the same scale as the student's score.
 */

import {
  CLASS_CLEAR_GAP,
  CLASS_MIN_ITEMS,
  DRIVER_MIN_GROUP,
  TIMING_FEW_DAYS_HOURS,
  TIMING_LAST_MINUTE_HOURS,
  TIMING_SAME_DAY_HOURS,
} from "./constants";
import { mean, scoredItems, type ScoredItemContext } from "./shared";
import type { StatsCourse } from "./types";

const HOUR = 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${Math.round(n)}%`;
const points = (n: number) => `${round1(Math.abs(n))}`;

/** Each scored item with the Canvas extras of the assignment it came from. */
function withExtras(courses: readonly StatsCourse[], ctx: ScoredItemContext) {
  return courses.flatMap((course) => {
    const byId = new Map(course.items.map((i) => [i.id, i]));
    return scoredItems(course, ctx).flatMap((scored) => {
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
  /** Graded work with both a deadline and a submission time. */
  sample: number;
  takeaway: string | null;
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
  for (const { scored, item } of withExtras(courses, ctx)) {
    if (!item.submittedAt || !item.dueAt) continue;
    const hoursEarly = (item.dueAt.getTime() - item.submittedAt.getTime()) / HOUR;
    groups.get(timingBucketOf(hoursEarly))!.push(scored.percent);
  }
  const buckets: TimingBucket[] = BUCKETS.map((b) => {
    const list = groups.get(b.id)!;
    return { id: b.id, label: b.label, count: list.length, avg: mean(list) };
  });
  const total = buckets.reduce((s, b) => s + b.count, 0);

  // A comparison needs two buckets with enough work in each.
  const solid = buckets.filter((b) => b.count >= DRIVER_MIN_GROUP && b.avg !== null);
  if (solid.length < 2) return { buckets, sample: 0, takeaway: null };

  const best = solid.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = solid.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const gap = best.avg! - worst.avg!;
  const takeaway =
    gap < CLASS_CLEAR_GAP
      ? `When you hand work in makes little difference to your score: every group with enough work averages within ${points(gap)} points of the others.`
      : `Your best scores come from work handed in ${best.label.toLowerCase()} (${pct(best.avg!)} over ${best.count}), against ${pct(worst.avg!)} for work handed in ${worst.label.toLowerCase()} (${worst.count}). That's a pattern in your scores, not proof the timing causes it.`;
  return { buckets, sample: total, takeaway };
}

// ---------------------------------------------------------------------------
// Real strengths

export interface StrengthItem {
  itemId: string;
  title: string;
  /** All 0–100, as percents of the assignment's points. */
  you: number;
  classMin: number;
  classQ1: number;
  classMedian: number;
  classQ3: number;
  classMax: number;
  classMean: number;
}

export interface CourseStrength {
  courseId: string;
  code: string;
  color: string;
  /** Assignments compared. */
  count: number;
  you: number;
  classAvg: number;
  /** you − classAvg, in points. */
  diff: number;
  items: StrengthItem[];
}

export interface RealStrengths {
  /** Strongest against the class first. */
  courses: CourseStrength[];
  /** Courses with class statistics on some work, but too little to compare. */
  tooFew: { code: string; count: number }[];
  sample: number;
  takeaway: string | null;
}

function strengthItems(course: StatsCourse, ctx: ScoredItemContext): StrengthItem[] {
  const byId = new Map(course.items.map((i) => [i.id, i]));
  const out: StrengthItem[] = [];
  for (const scored of scoredItems(course, ctx)) {
    const item = byId.get(scored.itemId);
    const stats = item?.classStats;
    if (!item || !stats || item.pointsPossible <= 0) continue;
    const toPct = (v: number) => (v / item.pointsPossible) * 100;
    out.push({
      itemId: item.id,
      title: item.title,
      you: scored.percent,
      classMin: toPct(stats.min),
      classQ1: toPct(stats.q1),
      classMedian: toPct(stats.median),
      classQ3: toPct(stats.q3),
      classMax: toPct(stats.max),
      classMean: toPct(stats.mean),
    });
  }
  return out;
}

export function realStrengths(courses: readonly StatsCourse[], ctx: ScoredItemContext): RealStrengths {
  const rows: CourseStrength[] = [];
  const tooFew: { code: string; count: number }[] = [];
  for (const course of courses) {
    const items = strengthItems(course, ctx);
    if (items.length === 0) continue;
    if (items.length < CLASS_MIN_ITEMS) {
      tooFew.push({ code: course.code, count: items.length });
      continue;
    }
    const you = mean(items.map((i) => i.you))!;
    const classAvg = mean(items.map((i) => i.classMean))!;
    rows.push({
      courseId: course.id,
      code: course.code,
      color: course.color,
      count: items.length,
      you,
      classAvg,
      diff: you - classAvg,
      items,
    });
  }
  rows.sort((a, b) => b.diff - a.diff || a.code.localeCompare(b.code));
  if (rows.length === 0) return { courses: [], tooFew, sample: 0, takeaway: null };

  const sample = rows.reduce((s, r) => s + r.count, 0);
  const top = rows[0];
  const bottom = rows[rows.length - 1];
  let takeaway: string;
  if (rows.length === 1) {
    takeaway =
      Math.abs(top.diff) < CLASS_CLEAR_GAP
        ? `${top.code}: you're right in line with the class average (${pct(top.you)} against ${pct(top.classAvg)}).`
        : `${top.code}: you average ${pct(top.you)}, ${points(top.diff)} points ${top.diff > 0 ? "above" : "below"} the class (${pct(top.classAvg)}).`;
  } else if (top.diff >= CLASS_CLEAR_GAP && bottom.diff <= -CLASS_CLEAR_GAP) {
    takeaway = `You beat the class most in ${top.code} (+${points(top.diff)} points) and trail it most in ${bottom.code} (−${points(bottom.diff)}).`;
  } else if (top.diff >= CLASS_CLEAR_GAP) {
    takeaway = `You beat the class most in ${top.code} (+${points(top.diff)} points) and are in line with it elsewhere.`;
  } else if (bottom.diff <= -CLASS_CLEAR_GAP) {
    takeaway = `You trail the class most in ${bottom.code} (−${points(bottom.diff)} points) and are in line with it elsewhere.`;
  } else {
    takeaway = "You're in line with the class average in every course we can compare.";
  }
  return { courses: rows, tooFew, sample, takeaway };
}

// ---------------------------------------------------------------------------
// Difficulty-adjusted trend

export interface DifficultyHalf {
  avg: number;
  classAvg: number;
  count: number;
  /** You compared with the class, in words: "2.1 below the class". */
  gapText: string;
}

export interface DifficultyTrend {
  /** The change in your average from the first half of the semester to the second. */
  rawChange: number;
  /** How much of it is the class's own average moving (negative = the class got harder). */
  classChange: number;
  /** How much is you against the class (negative = you slipped compared with everyone else). */
  youChange: number;
  firstHalf: DifficultyHalf;
  secondHalf: DifficultyHalf;
  /** The three changes in plain words, for the box. */
  changes: { label: string; text: string }[];
  /** The week the semester is split at. */
  splitWeek: number;
  sample: number;
  takeaway: string | null;
}

/**
 * Splits the semester in the middle of its weeks and uses only assignments with class statistics, so the
 * two parts add up exactly: raw change = class change + your change against the class.
 */
export function difficultyTrend(courses: readonly StatsCourse[], ctx: ScoredItemContext): DifficultyTrend | null {
  const everything = withExtras(courses, ctx);
  const weeks = everything.map((e) => e.scored.week).filter((w): w is number => w !== null);
  if (weeks.length === 0) return null;
  const splitWeek = (Math.min(...weeks) + Math.max(...weeks)) / 2;

  type Row = { week: number; you: number; classMean: number };
  const rows: Row[] = [];
  for (const { scored, item } of everything) {
    if (scored.week === null || !item.classStats || item.pointsPossible <= 0) continue;
    rows.push({
      week: scored.week,
      you: scored.percent,
      classMean: (item.classStats.mean / item.pointsPossible) * 100,
    });
  }
  const first = rows.filter((r) => r.week <= splitWeek);
  const second = rows.filter((r) => r.week > splitWeek);
  if (first.length < DRIVER_MIN_GROUP || second.length < DRIVER_MIN_GROUP) return null;

  const summary = (list: Row[]): DifficultyHalf => {
    const avg = mean(list.map((r) => r.you))!;
    const classAvg = mean(list.map((r) => r.classMean))!;
    const gap = avg - classAvg;
    return {
      avg,
      classAvg,
      count: list.length,
      gapText: Math.abs(gap) < 1 ? "level with the class" : `${points(gap)} ${gap < 0 ? "below" : "above"} the class`,
    };
  };
  const a = summary(first);
  const b = summary(second);
  const rawChange = b.avg - a.avg;
  const classChange = b.classAvg - a.classAvg;
  const youChange = rawChange - classChange;

  const classFlat = Math.abs(classChange) < 1;
  const youFlat = Math.abs(youChange) < 1;
  const moved = (n: number) => (Math.abs(n) < 1 ? "about the same" : `${n > 0 ? "up" : "down"} ${points(n)} points`);
  let takeaway: string;
  if (Math.abs(rawChange) < 1 && classFlat && youFlat) {
    takeaway =
      "Your average and the class's average both barely moved between the first half of the semester and the second.";
  } else {
    const classWords = classFlat
      ? "the class's average stayed about the same"
      : classChange < 0
        ? `the class's average fell ${points(classChange)} points, so the work got harder`
        : `the class's average rose ${points(classChange)} points, so the work got easier`;
    const youWords = youFlat
      ? "you stayed level with the class"
      : youChange < 0
        ? `you slipped ${points(youChange)} points against the class`
        : `you pulled ${points(youChange)} points ahead of the class`;
    const lead =
      Math.abs(rawChange) < 1
        ? "Your average stayed about the same from the first half of the semester to the second."
        : `Your average went ${rawChange > 0 ? "up" : "down"} ${points(rawChange)} points from the first half of the semester to the second.`;
    takeaway = `${lead} ${classWords[0].toUpperCase()}${classWords.slice(1)}, and ${youWords}.`;
  }
  const changes = [
    { label: "Your average", text: `${moved(rawChange)} (${pct(a.avg)} to ${pct(b.avg)})` },
    { label: "The class's average", text: `${moved(classChange)} (${pct(a.classAvg)} to ${pct(b.classAvg)})` },
    {
      label: "You compared with the class",
      text: youFlat ? "no real change" : `${youChange > 0 ? "gained" : "lost"} ${points(youChange)} points`,
    },
  ];
  return {
    rawChange,
    classChange,
    youChange,
    firstHalf: a,
    secondHalf: b,
    changes,
    splitWeek,
    sample: rows.length,
    takeaway,
  };
}
