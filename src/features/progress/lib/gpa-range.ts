/**
 * Where this semester's GPA could end, from the work still to come: a low case, a likely case and a high case.
 * - likely: every remaining item at the student's typical score on that kind of work.
 * - low: every remaining item at the lowest score they have had so far in the course (typical minus 10 if none).
 * - high: every remaining item at 100%.
 * Pure; courses with a final grade, Pass / Fail, no credits or no grade yet behave as in computeGpa.
 */

import { buildWhatIf, projectFinal, usualScores } from "@/features/courses/lib/what-if";
import { WORK_KIND_LABEL, type WorkKind } from "@/shared/stats/kind-of-work";
import { currentGrade, isPassTarget, isRegular, letterFor, remainingItems } from "@/shared/grades";
import type { CourseGradeInput } from "@/shared/grades";
import { pointsFor, type FinalGrade, type GradeScaleRow } from "@/shared/gpa";

export interface RangeCourse {
  /** Shown when a goal is out of reach. */
  code?: string;
  input: CourseGradeInput;
  /** Credits counted in GPA, or null when not set. */
  gradedCredits: number | null;
  /** The goal letter or "Pass"; null while the student hasn't chosen one. */
  targetGrade: string | null;
  /** When the goal was chosen; null with a letter means an old default nobody confirmed. */
  goalSetAt?: Date | number | null;
  final?: FinalGrade | null;
}

export type Case = "low" | "likely" | "high";

/** How one in-progress course reaches its expected finish, in the student's own numbers. */
export interface CourseExpectation {
  code: string;
  credits: number;
  nowPercent: number;
  nowLetter: string | null;
  likelyPercent: number;
  likelyLetter: string | null;
  /** What is still to come, by kind of work: how many items, and the score each is counted at. */
  left: { kind: WorkKind; label: string; count: number; usual: number | null; fromCourse: boolean }[];
}

/** Why a course is not in the GPA figures at all. */
export type LeftOutReason = "pass-fail" | "no-credits" | "no-grade" | "not-a-letter";

export interface SemesterRange {
  /** Credits that count in the low, likely and high cases. */
  credits: number;
  /** Credits behind the goal figure: the same courses, minus any with no usable goal. */
  goalCredits: number;
  /** Credits-times-points totals. `goal` counts each course at its goal grade, or at its best possible grade when the goal is out of reach. */
  points: Record<Case | "goal", number>;
  /** Courses whose goal grade is out of reach, counted at the best grade still possible. */
  capped: { code: string; goal: string; best: string }[];
  /** Courses counted in the goal figure whose goal is an old default the student never confirmed. */
  defaultGoals: string[];
  /** Courses in the three cases but not the goal figure, because no goal is set (or it isn't on the scale). */
  noGoal: string[];
  /** Courses in none of the figures, and why. */
  leftOut: { code: string; reason: LeftOutReason }[];
  /** How many courses were looked at. */
  courseCount: number;
  /** For each course still being graded: where it is today, where it is expected to finish and why. */
  expectations: CourseExpectation[];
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
  const out: SemesterRange = {
    credits: 0,
    goalCredits: 0,
    points: { low: 0, likely: 0, high: 0, goal: 0 },
    capped: [],
    defaultGoals: [],
    noGoal: [],
    leftOut: [],
    courseCount: courses.length,
    expectations: [],
  };
  for (const c of courses) {
    const name = c.code ?? "A course";
    const out_ = (reason: LeftOutReason) => out.leftOut.push({ code: name, reason });
    if (isPassTarget(c.targetGrade)) {
      out_("pass-fail");
      continue;
    }
    const credits = c.final?.gradeType === "letter" && c.final.grade ? c.final.credits : c.gradedCredits;
    if (!credits) {
      out_("no-credits");
      continue;
    }

    const letters: Record<Case, string | null> = { low: null, likely: null, high: null };
    let goalLetter: string | null = null;
    let expectation: CourseExpectation | null = null;
    let cappedEntry: SemesterRange["capped"][number] | null = null;
    if (c.final?.gradeType === "letter" && c.final.grade) {
      for (const k of CASES) letters[k] = c.final.grade;
      goalLetter = c.final.grade;
    } else if (c.final) {
      out_(c.final.gradeType === "pass-fail" ? "pass-fail" : "not-a-letter");
      continue;
    } else {
      const current = currentGrade(c.input).percent;
      if (current === null) {
        out_("no-grade");
        continue;
      }
      const likely = usualScores(buildWhatIf(c.input, current));
      const floor = lowestGraded(c.input);
      const remaining = remainingItems(c.input);
      const scores: Record<Case, Record<string, number>> = { low: {}, likely, high: {} };
      for (const i of remaining) {
        scores.high[i.id] = 100;
        scores.low[i.id] = Math.max(0, Math.min(likely[i.id] ?? 0, floor ?? (likely[i.id] ?? 0) - 10));
      }
      // A course scale can stop above the bottom (no F row): a score below its lowest cutoff is still a fail, so it
      // counts at the lowest letter on the student's scale rather than dropping the course from the figures.
      const bottom = [...rows].sort((a, b) => a.points - b.points)[0]?.letter ?? null;
      for (const k of CASES)
        letters[k] = letterFor(projectFinal(c.input, scores[k]), c.input.scale ?? undefined) ?? bottom;
      const byKind = new Map<WorkKind, { count: number; usual: number | null; fromCourse: boolean }>();
      const model = buildWhatIf(c.input, current);
      for (const r of model.rows) {
        const e = byKind.get(r.kind) ?? { count: 0, usual: r.usualPercent, fromCourse: r.usualSource !== "kind" };
        e.count++;
        byKind.set(r.kind, e);
      }
      expectation = {
        code: name,
        credits,
        nowPercent: current,
        nowLetter: letterFor(current, c.input.scale ?? undefined),
        likelyPercent: projectFinal(c.input, scores.likely),
        likelyLetter: letters.likely,
        left: [...byKind.entries()].map(([kind, e]) => ({ kind, label: WORK_KIND_LABEL[kind], ...e })),
      };
      // The goal figure counts the goal letter as set, even when it can no longer be reached; those courses are
      // listed in `capped` so the page can say so.
      const goalPts = c.targetGrade ? pointsFor(rows, c.targetGrade) : null;
      const highPts = letters.high ? pointsFor(rows, letters.high) : null;
      goalLetter = goalPts === null ? null : c.targetGrade;
      if (c.targetGrade && goalPts !== null && highPts !== null && goalPts > highPts)
        cappedEntry = { code: name, goal: c.targetGrade, best: letters.high! };
    }
    const pts = CASES.map((k) => (letters[k] ? pointsFor(rows, letters[k]!) : null));
    if (pts.some((p) => p === null)) {
      out_("no-grade");
      continue;
    }
    out.credits += credits;
    if (expectation) out.expectations.push(expectation);
    CASES.forEach((k, idx) => (out.points[k] += pts[idx]! * credits));
    const goalPoints = goalLetter ? pointsFor(rows, goalLetter) : null;
    if (goalPoints === null) {
      out.noGoal.push(name);
      continue;
    }
    if (cappedEntry) out.capped.push(cappedEntry);
    if (!c.final && !c.goalSetAt) out.defaultGoals.push(name);
    out.goalCredits += credits;
    out.points.goal += goalPoints * credits;
  }
  return out;
}

export interface GpaRange {
  low: number;
  likely: number;
  high: number;
  /** If every goal is met (a goal that is out of reach counts at the best grade still possible); null when no course has a goal. */
  goal: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The range as GPAs, optionally on top of earlier credits and points (the cumulative GPA); null when nothing counts. */
export function gpaRange(
  semester: SemesterRange,
  before: { credits: number; qualityPoints: number } | null = null,
): GpaRange | null {
  const credits = semester.credits + (before?.credits ?? 0);
  if (credits <= 0 || semester.credits <= 0) return null;
  const at = (k: Case) => round2(((before?.qualityPoints ?? 0) + semester.points[k]) / credits);
  // The goal figure only counts courses that have a goal, so its credits can be fewer than the other three.
  const goalCredits = semester.goalCredits + (before?.credits ?? 0);
  const goal =
    semester.goalCredits > 0 ? round2(((before?.qualityPoints ?? 0) + semester.points.goal) / goalCredits) : null;
  return { low: at("low"), likely: at("likely"), high: at("high"), goal };
}
