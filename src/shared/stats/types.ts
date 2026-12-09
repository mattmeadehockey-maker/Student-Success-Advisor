/**
 * What the statistics module reads. Pure data: the server loader (src/lib/data/statistics.ts) fills
 * these from the database, and the tests build them by hand.
 */

import type { FinalGrade } from "@/shared/gpa";
import type { AssignmentStatus, CourseGradeInput } from "@/shared/grades";
import type { WorkKind } from "./kind-of-work";

/** How the whole class scored on one assignment, in the assignment's own points. Canvas shows it only when the instructor allows. */
export interface ClassStats {
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
}

/** One assignment, with the dates the grade engine doesn't need. */
export interface StatsItem {
  id: string;
  title: string;
  categoryId: string | null;
  /** "Uncategorized" when the assignment has no category. */
  categoryName: string;
  pointsPossible: number;
  score: number | null;
  status: AssignmentStatus;
  isExtraCredit: boolean;
  dueAt: Date | null;
  /** When the score was posted. */
  gradedAt: Date | null;
  /** The study-time estimate the Calendar uses for its busy weeks; null when there is none. */
  estimatedHours: number | null;
  /** When it was handed in (Canvas); null for work never submitted, graded by the instructor, or with no Canvas link. */
  submittedAt: Date | null;
  /** Seconds past the deadline when handed in; 0 = on time; null = unknown. */
  secondsLate: number | null;
  /** The late penalty Canvas took off, in points; null = none reported. */
  pointsDeducted: number | null;
  /** The class's scores on this assignment; null when Canvas doesn't share them. */
  classStats: ClassStats | null;
}

export interface StatsCourse {
  id: string;
  code: string;
  /** The official course name. Show it with `courseFullName` (src/lib/course-name.ts), which prefers the display name. */
  name: string;
  /** The student's own name for the course, or null. (`code` is already the name to show: display name or official code.) */
  displayName?: string | null;
  /** Hex color. */
  color: string;
  /** Credits counted in GPA, or null when not set. */
  gradedCredits: number | null;
  /** The goal letter or "Pass"; null while the student has not chosen one. */
  targetGrade: string | null;
  /** When the goal was chosen; null with a letter means an old default nobody confirmed. */
  goalSetAt?: Date | null;
  /** The student's own passing line for a Pass / Fail target; null = the scale's lowest passing letter. */
  passingPercent: number | null;
  /** "YYYY-MM-DD". */
  termStartDate: string;
  /** Each category's weight here, and the weight Canvas last reported for it (null when Canvas never did). */
  weights: { id: string; name: string; weight: number; canvasWeight: number | null }[];
  /** The grade engine's view of the course (categories, scale, items). */
  input: CourseGradeInput;
  items: StatsItem[];
  /** The final grade from the transcript once the course is finished; GPA then counts it instead of today's letter. */
  final?: FinalGrade | null;
}

/** A graded score that counts: not excused, not ungraded, not dropped. */
export interface ScoredItem {
  itemId: string;
  courseId: string;
  courseCode: string;
  title: string;
  categoryName: string;
  type: WorkKind;
  /** Points earned / points possible, 0–100 (above 100 with a bonus). */
  percent: number;
  earned: number;
  possible: number;
  isExtraCredit: boolean;
  dueAt: Date | null;
  gradedAt: Date | null;
  /** "YYYY-MM-DD" in the student's time zone: the due day, or the graded day when there is no due date. */
  day: string | null;
  /** Week of the semester (1 = the week the semester starts); null with no date. May be 0 or less before it. */
  week: number | null;
  /**
   * Far below the rest of the course's scores, so likely a placeholder or a mistake rather than real performance.
   * Insights leave these out (the grade engine and the Checks tab do not).
   */
  suspect: boolean;
}
