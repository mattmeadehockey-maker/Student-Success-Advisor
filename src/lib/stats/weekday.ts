/**
 * Scores by the day of the week the work was due. The day is the due date in the student's time zone, so work with no
 * due date is left out.
 */

import { DRIVER_MIN_GROUP } from "./constants";
import { allInsightItems, mean, type ScoredItemContext } from "./shared";
import type { StatsCourse } from "./types";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** Best and worst days closer than this many points are not a pattern. */
export const WEEKDAY_MIN_GAP = 3;

export interface WeekdayRow {
  /** 0 = Monday ... 6 = Sunday. */
  index: number;
  day: (typeof WEEKDAYS)[number];
  count: number;
  /** Average score, 0–100; null with no work due that day. */
  avg: number | null;
  /** Enough scores that the average means something. */
  solid: boolean;
}

export interface WeekdayScores {
  rows: WeekdayRow[];
  best: WeekdayRow | null;
  worst: WeekdayRow | null;
  sample: number;
  takeaway: string | null;
}

/** 0 = Monday ... 6 = Sunday for a moment in the given time zone. */
export function weekdayIndex(date: Date, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(date);
  return WEEKDAYS.indexOf(name as (typeof WEEKDAYS)[number]);
}

const pct = (n: number) => `${Math.round(n)}%`;

export function scoresByWeekday(courses: readonly StatsCourse[], ctx: ScoredItemContext): WeekdayScores {
  const groups: number[][] = WEEKDAYS.map(() => []);
  for (const s of allInsightItems(courses, ctx)) {
    if (!s.dueAt) continue;
    const i = weekdayIndex(s.dueAt, ctx.timeZone);
    if (i >= 0) groups[i].push(s.percent);
  }
  const rows: WeekdayRow[] = WEEKDAYS.map((day, index) => ({
    index,
    day,
    count: groups[index].length,
    avg: mean(groups[index]),
    solid: groups[index].length >= DRIVER_MIN_GROUP,
  }));
  const solid = rows.filter((r) => r.solid);
  const sample = rows.reduce((s, r) => s + r.count, 0);
  if (solid.length < 2) return { rows, best: null, worst: null, sample: 0, takeaway: null };

  const best = solid.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = solid.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const takeaway =
    best.avg! - worst.avg! < WEEKDAY_MIN_GAP
      ? "Your scores barely change with the day work is due."
      : `You score best on work due ${best.day} (${pct(best.avg!)}) and lowest on ${worst.day} (${pct(worst.avg!)}).`;
  return { rows, best, worst, sample, takeaway };
}
