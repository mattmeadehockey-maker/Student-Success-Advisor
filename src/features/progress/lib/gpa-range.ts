/**
 * Where this semester's GPA could end, from the work still to come: a low case, a likely case and a high case.
 * - likely: every remaining item at the student's typical score on that kind of work.
 * - low: every remaining item at the lowest score they have had so far in the course (typical minus 10 if none).
 * - high: every remaining item at 100%.
 * Pure; courses with a final grade, Pass / Fail, no credits or no grade yet behave as in computeGpa.
 */

import { buildWhatIf, projectFinal, usualScores } from "@/features/courses/lib/what-if";
import { currentGrade, isPassTarget, isRegular, letterFor, remainingItems } from "@/shared/grades";
import type { CourseGradeInput } from "@/shared/grades";
import { pointsFor, type FinalGrade, type GradeScaleRow } from "@/shared/gpa";

export interface RangeCourse {
  /** Shown when a goal is out of reach. */
  code?: string;
  input: CourseGradeInput;
  /** Credits counted in GPA, or null when not set. */
  gradedCredits: number | null;
  targetGrade: string;
  final?: FinalGrade | null;
}

export type Case = "low" | "likely" | "high";

export interface SemesterRange {
  /** Credits that count, and the credits-times-points total for each case. */
  credits: number;
  /** The `goal` total counts every course at its goal grade, or at its best possible grade when the goal is out of reach. */
  points: Record<Case | "goal", number>;
  /** Courses whose goal grade is out of reach, counted at the best grade still possible. */
  capped: { code: string; goal: string; best: string }[];
}

const CASES: Case[] = ["low", "likely", "high"];

/** Lowest percent among the course's graded, regular items, or null when none is graded. */
function lowestGraded(input: CourseGradeInput): number | null {
  let lowest: number | null = null;
  for (const i of input.items) {
    if (i.status === "excused" || i.score === null || i.score === undefined) continue;
    if (!isRegular(i) || i.pointsPossible <= 0) continue;
    const pct = (i.score / i.pointsPossible) * 100;
    if (lowest === null || pct < lowest) lowest = pct;
  }
  return lowest;
}

export function projectSemester(courses: readonly RangeCourse[], rows: readonly GradeScaleRow[]): SemesterRange {
  const out: SemesterRange = { credits: 0, points: { low: 0, likely: 0, high: 0, goal: 0 }, capped: [] };
  for (const c of courses) {
    if (isPassTarget(c.targetGrade)) continue;
    const credits = c.final?.gradeType === "letter" && c.final.grade ? c.final.credits : c.gradedCredits;
    if (!credits) continue;

    const letters: Record<Case, string | null> = { low: null, likely: null, high: null };
    let goalLetter: string | null = null;
    let cappedEntry: SemesterRange["capped"][number] | null = null;
    if (c.final?.gradeType === "letter" && c.final.grade) {
      for (const k of CASES) letters[k] = c.final.grade;
      goalLetter = c.final.grade;
    } else if (c.final) {
      continue;
    } else {
      const current = currentGrade(c.input).percent;
      if (current === null) continue;
      const likely = usualScores(buildWhatIf(c.input, current));
      const floor = lowestGraded(c.input);
      const remaining = remainingItems(c.input);
      const scores: Record<Case, Record<string, number>> = { low: {}, likely, high: {} };
      for (const i of remaining) {
        scores.high[i.id] = 100;
        scores.low[i.id] = Math.max(0, Math.min(likely[i.id] ?? 0, floor ?? (likely[i.id] ?? 0) - 10));
      }
      for (const k of CASES) letters[k] = letterFor(projectFinal(c.input, scores[k]), c.input.scale ?? undefined);
      // The goal can't count above the best this course can still do, so the goal GPA never passes the high case.
      const goalPts = pointsFor(rows, c.targetGrade);
      const highPts = letters.high ? pointsFor(rows, letters.high) : null;
      if (goalPts !== null && highPts !== null && goalPts > highPts) {
        goalLetter = letters.high;
        cappedEntry = { code: c.code ?? "A course", goal: c.targetGrade, best: letters.high! };
      } else goalLetter = c.targetGrade;
    }
    const pts = CASES.map((k) => (letters[k] ? pointsFor(rows, letters[k]!) : null));
    const goalPoints = goalLetter ? pointsFor(rows, goalLetter) : null;
    if (pts.some((p) => p === null) || goalPoints === null) continue;
    if (cappedEntry) out.capped.push(cappedEntry);
    out.credits += credits;
    CASES.forEach((k, idx) => (out.points[k] += pts[idx]! * credits));
    out.points.goal += goalPoints * credits;
  }
  return out;
}

export interface GpaRange {
  low: number;
  likely: number;
  high: number;
  /** If every goal is met (a goal that is out of reach counts at the best grade still possible). */
  goal: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The range as GPAs, optionally on top of earlier credits and points (the cumulative GPA); null when nothing counts. */
export function gpaRange(
  semester: SemesterRange,
  before: { credits: number; qualityPoints: number } | null = null,
): GpaRange | null {
  const credits = semester.credits + (before?.credits ?? 0);
  if (credits <= 0 || semester.credits <= 0) return null;
  const at = (k: Case | "goal") => round2(((before?.qualityPoints ?? 0) + semester.points[k]) / credits);
  return { low: at("low"), likely: at("likely"), high: at("high"), goal: at("goal") };
}
