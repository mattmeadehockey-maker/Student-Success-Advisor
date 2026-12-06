/**
 * Week workload, used to highlight heavy weeks on the timeline.
 *
 * A week is heavy when the estimated hours of everything due in it reach
 * HEAVY_WEEK_HOURS, or it holds HEAVY_WEEK_EXAMS or more exams.
 */

import { DEFAULT_ITEM_HOURS, HEAVY_WEEK_EXAMS, HEAVY_WEEK_HOURS } from "@/shared/config";

const EXAM_PATTERN = /\b(exam|midterm|final)\b/i;

export function isExamTitle(title: string): boolean {
  return EXAM_PATTERN.test(title);
}

export interface LoadItem {
  title: string;
  estimatedHours: number | null;
}

export interface WeekLoad {
  hours: number;
  exams: number;
  heavy: boolean;
}

export function weekLoad(items: LoadItem[], extraExams = 0): WeekLoad {
  const hours = items.reduce((s, i) => s + (i.estimatedHours ?? DEFAULT_ITEM_HOURS), 0);
  const exams = items.filter((i) => isExamTitle(i.title)).length + extraExams;
  return { hours, exams, heavy: hours >= HEAVY_WEEK_HOURS || exams >= HEAVY_WEEK_EXAMS };
}
