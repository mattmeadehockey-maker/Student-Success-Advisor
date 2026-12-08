/**
 * The big bar on Today: one segment per course, each filled to how much of that course's final grade already has a
 * score. Pure; the shares come from the standing rows (features/home/lib/standing.ts).
 */

export interface BarCourse {
  courseId: string;
  code: string;
  color: string;
  /** Share of the course's final grade that is graded, 0–100. */
  gradedShare: number;
}

export interface BarSegment extends BarCourse {
  /** Fill of this segment, 0–100 (clamped). */
  fill: number;
}

export interface SemesterBar {
  segments: BarSegment[];
  /** Whole-semester figure, 0–100: the average of the segments (each course counts equally). */
  percent: number;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

export function semesterBar(courses: readonly BarCourse[]): SemesterBar {
  const segments = courses.map((c) => ({ ...c, fill: clamp(c.gradedShare) }));
  const percent = segments.length ? segments.reduce((s, c) => s + c.fill, 0) / segments.length : 0;
  return { segments, percent };
}
