/**
 * The three Today rings. Each is a plain count or ratio with a stated definition, so the page can say exactly what
 * it measures. Pure: callers pass in numbers they already have.
 */

import { BUSY_WEEK_HOURS } from "@/shared/config";

export interface RingValue {
  /** Short name shown under the ring. */
  label: string;
  /** 0–1, clamped for drawing. */
  fraction: number;
  /** The big text inside the ring. */
  display: string;
  /** One line stating exactly what is measured. */
  definition: string;
}

export interface GoalCourse {
  /** Projected final if remaining work scores at the student's usual level; null when unknown. */
  projectedPercent: number | null;
  /** Percent needed for the goal letter; null when the course has no goal. */
  goalPercent: number | null;
}

/** Goals on pace: courses whose projected final reaches the goal, out of courses that have both numbers. */
export function goalsRing(courses: GoalCourse[]): RingValue & { met: number; total: number } {
  const scored = courses.filter((c) => c.projectedPercent !== null && c.goalPercent !== null);
  const met = scored.filter((c) => (c.projectedPercent as number) >= (c.goalPercent as number)).length;
  return {
    label: "Goals on pace",
    met,
    total: scored.length,
    fraction: scored.length ? met / scored.length : 0,
    display: scored.length ? `${met} of ${scored.length}` : "—",
    definition:
      "Courses where your usual scores on the remaining work would still reach your goal grade. Needs a goal and some graded work.",
  };
}

/** Study hours this week against the busy line (BUSY_WEEK_HOURS by default). */
export function hoursRing(hours: number, busyLine: number = BUSY_WEEK_HOURS): RingValue & { over: boolean } {
  const rounded = Math.round(hours * 10) / 10;
  return {
    label: "Study hours",
    over: hours >= busyLine,
    fraction: busyLine > 0 ? Math.min(1, hours / busyLine) : 0,
    display: `${rounded} h`,
    definition: `Estimated hours for everything due this week. ${busyLine} h or more counts as a busy week.`,
  };
}

export interface SubmissionRecord {
  dueAt: Date | null;
  submittedAt: Date | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** On time: of work due in the last `days` days, the share submitted by its due date. */
export function onTimeRing(
  items: SubmissionRecord[],
  now: Date,
  days = 30,
): RingValue & { onTime: number; total: number } {
  const from = now.getTime() - days * DAY_MS;
  const due = items.filter((i) => i.dueAt && i.dueAt.getTime() >= from && i.dueAt.getTime() <= now.getTime());
  const onTime = due.filter((i) => i.submittedAt && i.submittedAt.getTime() <= (i.dueAt as Date).getTime()).length;
  return {
    label: "On time",
    onTime,
    total: due.length,
    fraction: due.length ? onTime / due.length : 0,
    display: due.length ? `${Math.round((onTime / due.length) * 100)}%` : "—",
    definition: `Assignments submitted by their due date, out of everything that came due in the last ${days} days.`,
  };
}
