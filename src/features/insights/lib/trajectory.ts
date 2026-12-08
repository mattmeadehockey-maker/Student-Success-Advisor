/**
 * How the semester went week by week: the average score in each week, with the Calendar's own busy-week rule
 * marking the busy ones. The plan's advice reads it.
 */

import { addDays, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import { weekLoad } from "@/features/planner/plan/load";
import type { StatsCourse } from "@/shared/stats/types";
import { WEEKLY_FLAT_WITHIN } from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext, weekOfSemester } from "@/shared/stats/scored-items";

// ---------------------------------------------------------------------------
// Semester arc: the average score in each week

export interface ArcWeek {
  /** Week of the semester (1 = the week it starts). */
  week: number;
  /** The Monday it begins, "YYYY-MM-DD". */
  weekStart: string;
  /** Average score on work due that week, or null when nothing due then is graded. */
  avg: number | null;
  /** How many graded scores the average uses. */
  scores: number;
  /** How many things are due that week, graded or not. */
  due: number;
  hours: number;
  exams: number;
  /** The Calendar's rule: 18+ estimated hours of work, or 2+ exams. */
  busy: boolean;
}

/** The day a semester week starts, as the arc chart labels it ("Sep 29"). */
export function weekStartLabel(w: Pick<ArcWeek, "weekStart">): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
    new Date(`${w.weekStart}T00:00:00Z`),
  );
}

export interface SemesterArc {
  weeks: ArcWeek[];
  best: ArcWeek | null;
  worst: ArcWeek | null;
  takeaway: string | null;
}

/**
 * `examDates` are the exam dates from the courses' key dates ("YYYY-MM-DD"). The Calendar counts them
 * on top of the exams it finds by title, so this does too and the two agree on which weeks are busy.
 */
export function semesterArc(
  courses: readonly StatsCourse[],
  examDates: readonly string[],
  ctx: ScoredItemContext,
): SemesterArc {
  const start = ctx.semesterStart;
  if (!start) return { weeks: [], best: null, worst: null, takeaway: null };

  const due = new Map<number, { title: string; estimatedHours: number | null }[]>();
  for (const course of courses) {
    for (const item of course.items) {
      if (!item.dueAt || item.status === "excused") continue;
      const week = weekOfSemester(ymdInTz(item.dueAt, ctx.timeZone), start);
      due.set(week, [...(due.get(week) ?? []), { title: item.title, estimatedHours: item.estimatedHours }]);
    }
  }
  const exams = new Map<number, number>();
  for (const day of examDates) {
    const week = weekOfSemester(day, start);
    exams.set(week, (exams.get(week) ?? 0) + 1);
  }
  const scores = new Map<number, number[]>();
  for (const course of courses) {
    for (const s of insightItems(course, ctx)) {
      if (s.week === null || s.isExtraCredit) continue;
      scores.set(s.week, [...(scores.get(s.week) ?? []), s.percent]);
    }
  }

  const known = [...due.keys(), ...exams.keys(), ...scores.keys()];
  if (known.length === 0) return { weeks: [], best: null, worst: null, takeaway: null };
  const first = Math.max(1, Math.min(...known));
  const last = Math.max(first, ...known);

  const weeks: ArcWeek[] = [];
  for (let week = first; week <= last; week++) {
    const load = weekLoad(due.get(week) ?? [], exams.get(week) ?? 0);
    const percents = scores.get(week) ?? [];
    weeks.push({
      week,
      weekStart: addDays(startOfWeek(start), (week - 1) * 7),
      avg: mean(percents),
      scores: percents.length,
      due: due.get(week)?.length ?? 0,
      hours: load.hours,
      exams: load.exams,
      busy: load.busy,
    });
  }

  const graded = weeks.filter((w) => w.avg !== null);
  const byAvg = [...graded].sort((a, b) => b.avg! - a.avg! || a.week - b.week);
  const best = byAvg[0] ?? null;
  const worst = byAvg[byAvg.length - 1] ?? null;
  let takeaway: string | null = null;
  if (graded.length >= 2 && best && worst) {
    const spread = best.avg! - worst.avg!;
    takeaway =
      spread < WEEKLY_FLAT_WITHIN
        ? "Your weekly average has barely moved all semester."
        : `Your best week was week ${best.week} (${Math.round(best.avg!)}%) and your toughest was week ${worst.week} (${Math.round(worst.avg!)}%).`;
  }
  return { weeks, best, worst, takeaway };
}
