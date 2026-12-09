/**
 * The cumulative GPA path: the GPA the student has today (every course at its standing plus the grades before the
 * app's courses), and the term GPA needed to reach a target. Plain arithmetic on the GPA function's own numbers.
 */

import { computeGpa, type GradeScaleRow, type PriorGpa } from "@/shared/gpa";
import type { StatsCourse } from "@/shared/stats/types";
import { toGpaCourse } from "@/shared/stats/gpa-course";

export interface CumulativeBase {
  /** Cumulative GPA today, rounded; null when nothing counts. */
  gpa: number | null;
  credits: number;
  qualityPoints: number;
  /** Where the grades before the app's courses come from: the transcript, the earlier GPA typed in Settings, or nowhere. */
  earlier?: "transcript" | "entered" | null;
}

/**
 * Every course the student has at today's standings (a finished one at its final grade), plus the grades before them:
 * the transcript's history or the hand-entered earlier GPA.
 */
export function cumulativeBase(
  courses: readonly StatsCourse[],
  scaleRows: readonly GradeScaleRow[],
  prior: PriorGpa | null,
  earlier: CumulativeBase["earlier"] = prior ? "entered" : null,
): CumulativeBase {
  const r = computeGpa(courses.map(toGpaCourse), scaleRows, prior);
  return { gpa: r.gpa, credits: r.credits, qualityPoints: r.qualityPoints, earlier };
}

export type GpaPath =
  | { status: "invalid"; message: string }
  /** The target is already met with any grades. */
  | { status: "secure"; needed: 0; best: number }
  | { status: "reachable"; needed: number; best: number }
  | { status: "out-of-reach"; needed: number; best: number };

/**
 * The term GPA needed over `remainingCredits` more credits to finish at `target`. `top` is the most the
 * scale gives (4.00), so a needed GPA above it is out of reach; `best` is the cumulative GPA straight top
 * grades would give.
 */
export function gpaPath(base: CumulativeBase, target: number, remainingCredits: number, top: number): GpaPath {
  if (!Number.isFinite(target) || target < 0 || target > top)
    return { status: "invalid", message: `Enter a GPA target between 0 and ${top.toFixed(2)}.` };
  if (!Number.isInteger(remainingCredits) || remainingCredits < 1 || remainingCredits > 200)
    return { status: "invalid", message: "Enter the credits you still plan to take, from 1 to 200." };

  const total = base.credits + remainingCredits;
  const needed = (target * total - base.qualityPoints) / remainingCredits;
  const best = (base.qualityPoints + top * remainingCredits) / total;
  if (needed <= 0) return { status: "secure", needed: 0, best };
  if (needed > top + 1e-9) return { status: "out-of-reach", needed, best };
  return { status: "reachable", needed, best };
}
