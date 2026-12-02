/**
 * Current grade over time, for the course card chart.
 *
 * Replays grading events in order: after each event, the current grade is
 * computed as if only items graded so far had scores. One point per event
 * time (events at the same instant collapse into one point).
 */

import { currentGrade } from "./engine";
import type { CourseGradeInput, GradeItem } from "./types";

export interface GradeEvent {
  itemId: string;
  /** When the score became known (posted, or the due date for a missing item). */
  at: Date;
}

export interface HistoryPoint {
  at: Date;
  percent: number;
}

export function gradeHistory(input: CourseGradeInput, events: GradeEvent[]): HistoryPoint[] {
  const sorted = [...events].sort((a, b) => a.at.getTime() - b.at.getTime());
  const known = new Set<string>();
  const points: HistoryPoint[] = [];

  const asOfNow = (item: GradeItem): GradeItem =>
    known.has(item.id) || item.status === "excused"
      ? item
      : { ...item, score: null, status: "upcoming" };

  for (let i = 0; i < sorted.length; i++) {
    known.add(sorted[i].itemId);
    const next = sorted[i + 1];
    if (next && next.at.getTime() === sorted[i].at.getTime()) continue;

    const percent = currentGrade({ ...input, items: input.items.map(asOfNow) }).percent;
    if (percent !== null) points.push({ at: sorted[i].at, percent });
  }
  return points;
}
