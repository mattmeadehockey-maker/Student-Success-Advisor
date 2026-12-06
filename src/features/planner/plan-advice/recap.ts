/**
 * Two small summaries of how things went, both plain counts and averages over data the student already has:
 *   - the recap of last week (Monday to Sunday before this week), shown collapsed on This week,
 *   - the plan scorecard (how many recommendations were followed), hidden until there are enough to mean something.
 * Averages come from the Statistics module's scored items; nothing here re-implements grade math. Pure and tested.
 */

import { addDays, formatDay, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import type { StatsCourse } from "@/shared/stats/types";
import type { FeedbackStatus } from "./store";
import { PLAN_SCORECARD_MIN } from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { allScoredItems } from "@/shared/stats/scored-items";

export interface WeekRecap {
  /** "YYYY-MM-DD" Monday and Sunday of last week. */
  from: string;
  to: string;
  /** "Nov 23 to Nov 29". */
  label: string;
  /** Items that were due last week (not extra credit, not excused). */
  due: number;
  /** How many of those now have a score that counts, and their average (0 to 100), or null with none. */
  graded: number;
  average: number | null;
  missing: number;
  late: number;
  /** Recommendations marked Done during last week. */
  followed: number;
}

export function weekRecap(
  courses: readonly StatsCourse[],
  opts: { today: string; timeZone: string; semesterStart: string | null; followedAt: readonly Date[] },
): WeekRecap {
  const from = addDays(startOfWeek(opts.today), -7);
  const to = addDays(from, 6);
  const inRange = (ymd: string | null) => ymd !== null && ymd >= from && ymd <= to;

  let due = 0;
  let missing = 0;
  let late = 0;
  for (const c of courses) {
    for (const item of c.items) {
      if (item.isExtraCredit || item.status === "excused" || !item.dueAt) continue;
      if (!inRange(ymdInTz(item.dueAt, opts.timeZone))) continue;
      due += 1;
      if (item.status === "missing") missing += 1;
      if (item.secondsLate !== null && item.secondsLate > 0) late += 1;
    }
  }
  const scores = allScoredItems(courses, { timeZone: opts.timeZone, semesterStart: opts.semesterStart })
    .filter((s) => s.dueAt !== null && inRange(ymdInTz(s.dueAt, opts.timeZone)) && !s.isExtraCredit)
    .map((s) => s.percent);

  const day = (ymd: string) => formatDay(ymd, { month: "short", day: "numeric" });
  return {
    from,
    to,
    label: `${day(from)} to ${day(to)}`,
    due,
    graded: scores.length,
    average: mean(scores),
    missing,
    late,
    followed: opts.followedAt.filter((d) => inRange(ymdInTz(d, opts.timeZone))).length,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The recap as short sentences, nothing but what the numbers say. */
export function recapLines(r: WeekRecap): string[] {
  const lines: string[] = [];
  if (r.due === 0) lines.push("Nothing was due last week.");
  else {
    lines.push(`${plural(r.due, "item was", "items were")} due last week.`);
    if (r.graded > 0 && r.average !== null)
      lines.push(`${plural(r.graded, "score")} so far, averaging ${Math.round(r.average)}%.`);
    else lines.push("None of it has a score yet.");
    if (r.missing > 0) lines.push(`${r.missing} ${r.missing === 1 ? "is" : "are"} marked missing.`);
    if (r.late > 0) lines.push(`${r.late} ${r.late === 1 ? "was" : "were"} handed in late.`);
  }
  if (r.followed > 0) lines.push(`You marked ${plural(r.followed, "recommendation")} done.`);
  return lines;
}

export interface Scorecard {
  followed: number;
  notUseful: number;
  /** Followed ones that became tasks, and how many of those tasks are finished. */
  tasksAdded: number;
  tasksFinished: number;
  /** Share of the recommendations you answered that you followed, 0 to 100. */
  followedShare: number;
}

/** What the student did with recommendations; null until at least PLAN_SCORECARD_MIN were followed. */
export function scorecard(
  marks: readonly { status: FeedbackStatus; taskId: string | null; taskDone: boolean | null }[],
): Scorecard | null {
  const done = marks.filter((m) => m.status === "done");
  if (done.length < PLAN_SCORECARD_MIN) return null;
  const notUseful = marks.filter((m) => m.status === "not-useful").length;
  return {
    followed: done.length,
    notUseful,
    tasksAdded: done.filter((m) => m.taskId !== null).length,
    tasksFinished: done.filter((m) => m.taskDone === true).length,
    followedShare: (done.length / (done.length + notUseful)) * 100,
  };
}
