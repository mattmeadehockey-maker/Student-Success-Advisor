/**
 * Section 2, "How you got here": how grades moved over the semester.
 *
 * Three views, all built on the same rules as everything else here: the running grade of every course
 * (the grade engine's own history), the average score in each week (with the Calendar's own busy-week
 * rule marking the busy ones), and the semester GPA week by week (the app's own GPA function).
 */

import { addDays, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import { courseFullName } from "@/shared/lib/course-name";
import { computeGpa, type GpaCourse, type GradeScaleRow } from "@/shared/gpa";
import { gradeHistory, letterFor, type GradeEvent } from "@/shared/grades";
import { weekLoad } from "@/features/planner/plan/load";
import type { StatsCourse } from "@/shared/stats/types";
import { DEFAULT_GRADE_SCALE, IMPACT_MIN_MOVE, IMPACT_START_SCORES, WEEKLY_FLAT_WITHIN } from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { insightItems, type ScoredItemContext, weekOfSemester } from "@/shared/stats/scored-items";

// ---------------------------------------------------------------------------
// Running grade by course

/**
 * When each score became known: when it was posted, else its due date (for a missing item), and never
 * later than now. The same events the course page's chart uses.
 */
export function gradeEventsOf(course: StatsCourse, now: Date): GradeEvent[] {
  const events: GradeEvent[] = [];
  for (const item of course.items) {
    if (item.status === "excused") continue;
    if (item.score === null && item.status !== "missing") continue;
    const at = item.gradedAt ?? item.dueAt ?? now;
    events.push({ itemId: item.id, at: at.getTime() > now.getTime() ? now : at });
  }
  return events;
}

export interface RunningLine {
  courseId: string;
  code: string;
  name: string;
  color: string;
  /** `t` is milliseconds since the epoch. */
  points: { t: number; percent: number }[];
}

export function runningGrades(courses: readonly StatsCourse[], now: Date): RunningLine[] {
  return courses.map((c) => ({
    courseId: c.id,
    code: c.code,
    name: c.name,
    color: c.color,
    points: gradeHistory(c.input, gradeEventsOf(c, now)).map((p) => ({ t: p.at.getTime(), percent: p.percent })),
  }));
}

/** One table of rows for a line chart: a row per moment, and each course's grade under its id. */
export function mergeRunningLines(lines: readonly RunningLine[]): Record<string, number>[] {
  const rows = new Map<number, Record<string, number>>();
  for (const line of lines) {
    for (const p of line.points) {
      const row = rows.get(p.t) ?? { t: p.t };
      row[line.courseId] = p.percent;
      rows.set(p.t, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

export function runningTakeaway(lines: readonly RunningLine[]): string | null {
  const moves = lines
    .filter((l) => l.points.length >= 2)
    .map((l) => ({ code: l.code, change: l.points[l.points.length - 1].percent - l.points[0].percent }));
  if (moves.length === 0) return null;
  const biggest = [...moves].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
  if (Math.abs(biggest.change) < 1) return "Your grades have held steady since your first graded work.";
  const points = Math.abs(biggest.change).toFixed(1);
  return `${biggest.code} has moved the most: ${biggest.change > 0 ? "up" : "down"} ${points} pts since its first graded work.`;
}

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

// ---------------------------------------------------------------------------
// GPA by week

export interface GpaTrajectory {
  points: { week: number; gpa: number }[];
  /** Credits behind the latest GPA; 0 when no course has credits and a grade. */
  credits: number;
}

/**
 * The semester GPA as it stood at the end of each week, from the grades known by then. Courses with no
 * credits, no grade yet, or a Pass / Fail target are left out, exactly as in the Dashboard's GPA.
 */
export function gpaByWeek(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  ctx: ScoredItemContext,
  now: Date,
): GpaTrajectory {
  const start = ctx.semesterStart;
  const none: GpaTrajectory = { points: [], credits: 0 };
  if (!start) return none;

  const histories = courses.map((course) => ({
    course,
    points: gradeHistory(course.input, gradeEventsOf(course, now)).map((p) => ({
      week: weekOfSemester(ymdInTz(p.at, ctx.timeZone), start),
      percent: p.percent,
    })),
  }));
  const eventWeeks = histories.flatMap((h) => h.points.map((p) => p.week));
  if (eventWeeks.length === 0) return none;

  const dueWeeks = courses.flatMap((c) =>
    c.items
      .filter((i) => i.dueAt && i.status !== "excused")
      .map((i) => weekOfSemester(ymdInTz(i.dueAt!, ctx.timeZone), start)),
  );
  // Grades posted before week 1 count from week 1 on, so the chart never starts at a "week 0".
  const first = Math.max(1, Math.min(...eventWeeks));
  const lastEvent = Math.max(...eventWeeks);
  const thisWeek = weekOfSemester(ymdInTz(now, ctx.timeZone), start);
  const lastDue = dueWeeks.length ? Math.max(...dueWeeks) : lastEvent;
  const end = Math.max(lastEvent, Math.min(thisWeek, lastDue));

  const points: GpaTrajectory["points"] = [];
  let credits = 0;
  for (let week = first; week <= end; week++) {
    const result = computeGpa(
      histories.map(({ course, points: pts }) => {
        const upToNow = pts.filter((p) => p.week <= week);
        const percent = upToNow.length ? upToNow[upToNow.length - 1].percent : null;
        return {
          id: course.id,
          code: course.code,
          targetGrade: course.targetGrade,
          gradedCredits: course.gradedCredits,
          letter: letterFor(percent, course.input.scale ?? [...DEFAULT_GRADE_SCALE]),
        };
      }),
      scaleRows,
    );
    credits = result.credits;
    if (result.gpa !== null) points.push({ week, gpa: result.gpa });
  }
  return { points, credits };
}

export interface GpaImpact {
  courseId: string;
  /** What the class is called on screen. */
  name: string;
  from: { percent: number; letter: string };
  to: { percent: number; letter: string };
  /** How much the semester GPA is higher (positive) or lower (negative) because of this class's move. */
  gpaEffect: number;
}

/**
 * Which class moved the semester GPA the most since it had enough scores to mean something. For each class with
 * credits, the GPA now is compared with the GPA if that one class were still at the letter it had at its
 * `IMPACT_START_SCORES`-th score; the class with the biggest difference wins. When no letter changed, the class
 * whose percent moved the most is returned with an effect of 0. Null when nothing moved enough.
 */
export function gpaImpact(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  now: Date,
): GpaImpact | null {
  const info = courses.map((course) => {
    const scale = course.input.scale ?? [...DEFAULT_GRADE_SCALE];
    const history = gradeHistory(course.input, gradeEventsOf(course, now));
    const start = history[IMPACT_START_SCORES - 1];
    const end = history[history.length - 1];
    return { course, scale, start, end, hasMore: history.length > IMPACT_START_SCORES };
  });
  const asGpaCourse = (c: (typeof info)[number], percent: number | null): GpaCourse => ({
    id: c.course.id,
    code: c.course.code,
    targetGrade: c.course.targetGrade,
    gradedCredits: c.course.gradedCredits,
    letter: letterFor(percent, c.scale),
  });
  const current = info.map((c) => asGpaCourse(c, c.end ? c.end.percent : null));
  const gpaNow = computeGpa(current, scaleRows).gpa;
  if (gpaNow === null) return null;

  let best: (GpaImpact & { move: number }) | null = null;
  info.forEach((c, i) => {
    if (!c.hasMore || !c.start || !c.end) return;
    const before = Math.min(100, c.start.percent);
    const after = Math.min(100, c.end.percent);
    const move = after - before;
    if (Math.abs(move) < IMPACT_MIN_MOVE) return;
    const earlier = current.map((g, j) => (j === i ? asGpaCourse(c, c.start.percent) : g));
    const gpaThen = computeGpa(earlier, scaleRows).gpa;
    const gpaEffect = gpaThen === null ? 0 : Math.round((gpaNow - gpaThen) * 100) / 100;
    const candidate = {
      courseId: c.course.id,
      name: courseFullName(c.course),
      from: { percent: before, letter: letterFor(c.start.percent, c.scale) ?? "" },
      to: { percent: after, letter: letterFor(c.end.percent, c.scale) ?? "" },
      gpaEffect,
      move,
    };
    if (
      !best ||
      Math.abs(candidate.gpaEffect) > Math.abs(best.gpaEffect) ||
      (Math.abs(candidate.gpaEffect) === Math.abs(best.gpaEffect) && Math.abs(move) > Math.abs(best.move))
    )
      best = candidate;
  });
  if (!best) return null;
  const { courseId, name, from, to, gpaEffect } = best as GpaImpact;
  return { courseId, name, from, to, gpaEffect };
}

/** One sentence: which class moved, what it did to the semester GPA. */
export function gpaImpactTakeaway(impact: GpaImpact | null): string | null {
  if (!impact) return null;
  const { name, from, to, gpaEffect } = impact;
  const verb = to.percent > from.percent ? "rose" : "fell";
  const move = `${name} ${verb} from ${from.percent.toFixed(1).replace(/\.0$/, "")}% to ${to.percent.toFixed(1).replace(/\.0$/, "")}%`;
  const letters = from.letter && to.letter && from.letter !== to.letter ? ` (${from.letter} to ${to.letter})` : "";
  if (gpaEffect === 0) return `${move}${letters}, but it did not change your semester GPA.`;
  return `${move}${letters}, which ${gpaEffect > 0 ? "raised" : "lowered"} your semester GPA by about ${Math.abs(gpaEffect).toFixed(2)}.`;
}
