/**
 * Owns GPA arithmetic for courses tracked in the app: a semester GPA, the newest semester's GPA, and the cumulative
 * GPA (blending in an earlier GPA or the transcript history from ./transcript.ts).
 *
 * GPA is credit-weighted: sum of (credits × points) over sum of credits, rounded to hundredths. Pass/fail courses,
 * courses with no credits entered and courses with no grade yet are left out.
 */

import { isPassTarget } from "@/shared/grades";
import { pointsFor, type GradeScaleRow, type PriorGpa } from "./scale";
import { withoutReplaced, type HistorySummary, type TranscriptGradeType } from "./transcript";

export type GpaSkipReason = "pass-fail" | "no-credits" | "no-grade" | "no-points";

export interface GpaCourse {
  id: string;
  code: string;
  /** The goal letter or "Pass"; null while the student has not chosen one. */
  targetGrade: string | null;
  gradedCredits: number | null;
  /** The letter the course stands at today, or null before any grade counts. */
  letter: string | null;
  /** The highest letter the course can still reach; its goal can't count above it. Unset: no limit known. */
  bestLetter?: string | null;
}

export interface GpaResult {
  /** Rounded to hundredths, or null when no course counts. */
  gpa: number | null;
  /** Credits that went into the GPA. */
  credits: number;
  /** Credits times GPA points, before rounding: the numerator of the GPA. */
  qualityPoints: number;
  counted: number;
  /** Credits from the hand-entered earlier GPA, already included in `credits` (cumulative only). */
  priorCredits: number;
  skipped: { id: string; code: string; reason: GpaSkipReason }[];
}

export function computeGpa(
  courses: readonly GpaCourse[],
  rows: readonly GradeScaleRow[],
  prior: PriorGpa | null = null,
): GpaResult {
  let weighted = prior ? prior.gpa * prior.credits : 0;
  let credits = prior ? prior.credits : 0;
  let counted = 0;
  const skipped: GpaResult["skipped"] = [];
  for (const c of courses) {
    const skip = (reason: GpaSkipReason) => skipped.push({ id: c.id, code: c.code, reason });
    if (isPassTarget(c.targetGrade)) skip("pass-fail");
    else if (!c.gradedCredits) skip("no-credits");
    else if (!c.letter) skip("no-grade");
    else {
      const points = pointsFor(rows, c.letter);
      if (points === null) skip("no-points");
      else {
        weighted += points * c.gradedCredits;
        credits += c.gradedCredits;
        counted++;
      }
    }
  }
  return {
    gpa: credits > 0 ? Math.round((weighted / credits) * 100) / 100 : null,
    credits,
    qualityPoints: weighted,
    counted,
    priorCredits: prior?.credits ?? 0,
    skipped,
  };
}

/** A course's final grade from the transcript (with the student's keep-which-value choice applied). */
export interface FinalGrade {
  grade: string | null;
  gradeType: TranscriptGradeType;
  /** The credits the transcript counts the course for. */
  credits: number;
  /** Where it came from: the imported transcript (default), or the student marking the course finished. */
  source?: "transcript" | "reported";
  /** The final percent the student reported, when they gave one. */
  percent?: number | null;
}

/**
 * A course as GPA counts it once its final grade is on the transcript: that letter and those credits, not the grade
 * its entered scores work out to today. A pass/fail final counts as pass/fail; a withdrawal or incomplete has no
 * letter, so it doesn't count. Without a final grade the course is unchanged.
 */
export function withFinalGrade(course: GpaCourse, final: FinalGrade | null | undefined): GpaCourse {
  if (!final) return course;
  if (final.gradeType === "letter" && final.grade)
    return { ...course, targetGrade: final.grade, letter: final.grade, gradedCredits: final.credits, bestLetter: null };
  if (final.gradeType === "pass-fail") return { ...course, targetGrade: "Pass", letter: null };
  return { ...course, letter: null };
}

export interface SemesterGpa {
  semesterId: string;
  name: string;
  result: GpaResult;
}

/**
 * The GPA figures on the Gradebook's Courses tab. Standings are as of today, from the grades entered so far.
 * - latest: the newest semester (first in the student's order) that has any courses.
 * - completed: the cumulative GPA before that semester: the transcript history (or the hand-entered earlier GPA)
 *   plus every older semester.
 * - cumulative: the cumulative GPA with the newest semester added at today's letters, i.e. where it ends up if those
 *   grades hold. Courses outside any semester count here too.
 */
export function gpaSummary(
  semesters: readonly { id: string; name: string; courses: readonly GpaCourse[] }[],
  loose: readonly GpaCourse[],
  rows: readonly GradeScaleRow[],
  prior: PriorGpa | null = null,
  history: HistorySummary | null = null,
): {
  latest: SemesterGpa | null;
  completed: GpaResult;
  cumulative: GpaResult;
  /** The cumulative GPA if every course in the newest semester ends at its goal grade. */
  atGoals: GpaResult;
  /** Courses whose goal grade is out of reach (still counted at the goal letter). */
  capped: { code: string; goal: string; best: string }[];
  creditsEarned: number | null;
} {
  const newest = semesters.find((s) => s.courses.length > 0);
  const older = semesters.filter((s) => s !== newest).flatMap((s) => s.courses);
  // The newest semester's courses at their goal letters (pass/fail ones keep counting as they do today). A goal that
  // is out of reach still counts at the goal letter (it is listed in `capped` so screens can say so).
  const capped: { code: string; goal: string; best: string }[] = [];
  const atGoalCourses = (newest?.courses ?? []).map((c) => {
    // A course with no grade yet stays out, as it is for the GPA tab's goal figure: both screens count the same courses.
    if (isPassTarget(c.targetGrade) || !c.letter) return c;
    // No goal chosen: the course is left out of the goal figure, as on the GPA tab.
    if (!c.targetGrade) return { ...c, letter: null };
    const goalPoints = pointsFor(rows, c.targetGrade);
    const bestPoints = c.bestLetter ? pointsFor(rows, c.bestLetter) : null;
    if (c.bestLetter && goalPoints !== null && bestPoints !== null && bestPoints < goalPoints) {
      capped.push({ code: c.code, goal: c.targetGrade, best: c.bestLetter });
    }
    return { ...c, letter: c.targetGrade };
  });
  return {
    latest: newest ? { semesterId: newest.id, name: newest.name, result: computeGpa(newest.courses, rows) } : null,
    completed: cumulativeGpa(older, rows, prior, history),
    cumulative: cumulativeGpa([...semesters.flatMap((s) => s.courses), ...loose], rows, prior, history),
    atGoals: cumulativeGpa([...older, ...atGoalCourses, ...loose], rows, prior, history),
    capped,
    creditsEarned: history && history.rowCount > 0 ? history.totals.creditsEarned : null,
  };
}

/**
 * The cumulative GPA over the transcript's history plus the app's own courses at today's standings. With a
 * transcript, the hand-entered earlier GPA is left out (the transcript replaces it, so nothing counts twice).
 */
export function cumulativeGpa(
  courses: readonly GpaCourse[],
  scale: readonly GradeScaleRow[],
  prior: PriorGpa | null,
  history: HistorySummary | null,
): GpaResult {
  if (!history || history.rowCount === 0) return computeGpa(courses, scale, prior);
  return computeGpa(withoutReplaced(courses, history), scale, history.prior);
}
