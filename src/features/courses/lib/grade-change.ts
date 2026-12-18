/**
 * How a course's grade has moved lately, in plain words for the course card. Pure.
 * Compares the newest point on the grade history with the newest one at least two weeks older, or with the first one
 * when the history is shorter (but spans at least three days). Fewer than two points, or too short a span: nothing.
 */

import type { ChartPoint } from "@/shared/data/courses";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 14;
const MIN_DAYS = 3;
/** Moves smaller than this many percentage points read as steady. */
const STEADY_BELOW = 0.5;

export interface GradeChange {
  direction: "up" | "down" | "steady";
  /** Percentage points, rounded to one decimal, always positive. */
  points: number;
  /** Days between the two points compared. */
  days: number;
}

export function gradeChange(history: readonly ChartPoint[]): GradeChange | null {
  if (history.length < 2) return null;
  const sorted = [...history].sort((a, b) => a.t - b.t);
  const last = sorted[sorted.length - 1];
  const older = sorted.filter((p) => p.t <= last.t - WINDOW_DAYS * DAY);
  const from = older.length > 0 ? older[older.length - 1] : sorted[0];
  const days = Math.round((last.t - from.t) / DAY);
  if (days < MIN_DAYS) return null;
  const delta = last.percent - from.percent;
  const points = Math.round(Math.abs(delta) * 100) / 100;
  return { direction: Math.abs(delta) < STEADY_BELOW ? "steady" : delta > 0 ? "up" : "down", points, days };
}

/** "up 2.1 pts in 2 weeks", "steady over 2 weeks". */
export function changeWords(c: GradeChange): string {
  const span = c.days >= 10 ? `${Math.round(c.days / 7)} weeks` : `${c.days} days`;
  if (c.direction === "steady") return `Steady over ${span}`;
  return `${c.direction === "up" ? "Up" : "Down"} ${c.points.toFixed(2)} pts in ${span}`;
}
