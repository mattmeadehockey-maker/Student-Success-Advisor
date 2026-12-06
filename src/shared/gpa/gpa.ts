/**
 * Owns GPA arithmetic for courses tracked in the app: a semester GPA, the newest semester's GPA, and the cumulative
 * GPA (blending in an earlier GPA or the transcript history from ./transcript.ts).
 *
 * GPA is credit-weighted: sum of (credits × points) over sum of credits, rounded to hundredths. Pass/fail courses,
 * courses with no credits entered and courses with no grade yet are left out.
 */

import { isPassTarget } from "@/shared/grades";
import { pointsFor, type GradeScaleRow, type PriorGpa } from "./scale";
import { withoutReplaced, type HistorySummary } from "./transcript";

export type GpaSkipReason = "pass-fail" | "no-credits" | "no-grade" | "no-points";

export interface GpaCourse {
  id: string;
  code: string;
  targetGrade: string;
  gradedCredits: number | null;
  /** The letter the course stands at today, or null before any grade counts. */
  letter: string | null;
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

export interface SemesterGpa {
  semesterId: string;
  name: string;
  result: GpaResult;
}

/**
 * The newest semester (first in the student's order) that has any courses, and the cumulative GPA over
 * every course. Standings are as of today, from the grades entered so far.
 */
export function gpaSummary(
  semesters: readonly { id: string; name: string; courses: readonly GpaCourse[] }[],
  loose: readonly GpaCourse[],
  rows: readonly GradeScaleRow[],
  prior: PriorGpa | null = null,
  history: HistorySummary | null = null,
): { latest: SemesterGpa | null; cumulative: GpaResult; creditsEarned: number | null } {
  const newest = semesters.find((s) => s.courses.length > 0);
  return {
    latest: newest ? { semesterId: newest.id, name: newest.name, result: computeGpa(newest.courses, rows) } : null,
    cumulative: cumulativeGpa([...semesters.flatMap((s) => s.courses), ...loose], rows, prior, history),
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
