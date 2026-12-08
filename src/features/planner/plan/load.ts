/**
 * Week workload, used to highlight busy weeks on the timeline.
 *
 * A week is busy when the estimated hours of everything due in it reach
 * BUSY_WEEK_HOURS, or it holds BUSY_WEEK_EXAMS or more exams.
 */

import { BUSY_WEEK_EXAMS, BUSY_WEEK_HOURS } from "@/shared/config";
import { isExamTitle } from "./exam-title";
import { effectiveHours } from "./subtasks";

export { isExamTitle };

export interface LoadItem {
  title: string;
  estimatedHours: number | null;
  /** 0–100; lets the default estimate scale with weight. Omit when unknown. */
  shareOfFinal?: number;
}

export interface WeekLoad {
  hours: number;
  exams: number;
  busy: boolean;
}

export function weekLoad(items: LoadItem[], extraExams = 0): WeekLoad {
  const hours = items.reduce((s, i) => s + effectiveHours({ shareOfFinal: 0, ...i }), 0);
  const exams = items.filter((i) => isExamTitle(i.title)).length + extraExams;
  return { hours, exams, busy: hours >= BUSY_WEEK_HOURS || exams >= BUSY_WEEK_EXAMS };
}
