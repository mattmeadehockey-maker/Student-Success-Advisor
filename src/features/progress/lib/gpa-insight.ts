/**
 * The arithmetic behind the GPA tab's verdict, scale, GPA lines and letter what-if. Pure.
 */

import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { pointsFor, type GpaLine, type GradeScaleRow } from "@/shared/gpa";
import type { GradeScaleEntry } from "@/shared/grades";
import { gpaPath, type CumulativeBase } from "./gpa-path";

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// The course to watch
// ---------------------------------------------------------------------------

export interface EdgeCourse {
  code: string;
  /** The grade today, or null before anything is graded. */
  percent: number | null;
  credits: number | null;
  /** The course's own letter cutoffs; the default scale when unset. */
  scale?: readonly GradeScaleEntry[];
}

export interface Edge {
  code: string;
  /** "above": the grade sits just over `letter`'s cutoff and could slip below it. "below": just under `letter`'s. */
  side: "above" | "below";
  letter: string;
  /** Percentage points to that cutoff. */
  gap: number;
}

/** How close a course has to be to a cutoff to be worth naming. */
export const EDGE_WINDOW = 1.5;

/**
 * The counted course whose grade sits closest to a letter cutoff, either just above one (it could drop) or just below
 * the next (it could rise). Ties go to the course with more credits. Null when no course is within EDGE_WINDOW.
 */
export function closestEdge(courses: readonly EdgeCourse[]): Edge | null {
  let best: (Edge & { credits: number }) | null = null;
  for (const c of courses) {
    if (c.percent === null || !c.credits) continue;
    const scale = [...(c.scale?.length ? c.scale : DEFAULT_GRADE_SCALE)].sort((a, b) => b.minPercent - a.minPercent);
    const at = scale.findIndex((s) => c.percent! >= s.minPercent);
    const candidates: Edge[] = [];
    if (at >= 0)
      candidates.push({ code: c.code, side: "above", letter: scale[at].letter, gap: c.percent - scale[at].minPercent });
    const up = at === -1 ? scale[scale.length - 1] : scale[at - 1];
    if (up) candidates.push({ code: c.code, side: "below", letter: up.letter, gap: up.minPercent - c.percent });
    for (const e of candidates) {
      if (e.gap > EDGE_WINDOW) continue;
      if (!best || e.gap < best.gap - 1e-9 || (Math.abs(e.gap - best.gap) < 1e-9 && c.credits > best.credits))
        best = { ...e, credits: c.credits };
    }
  }
  if (!best) return null;
  return { code: best.code, side: best.side, letter: best.letter, gap: Math.round(best.gap * 100) / 100 };
}

// ---------------------------------------------------------------------------
// GPA lines
// ---------------------------------------------------------------------------

export type LineTone = "safe" | "close" | "reachable" | "below" | "out";

export interface LineStatus {
  tone: LineTone;
  /** The GPA it's measured with minus the line (likely finish where there is one). */
  margin: number | null;
  /** One plain sentence: what it takes, or how safe it is. */
  note: string;
}

export interface LineInputs {
  /** Likely cumulative GPA once the newest semester ends, else today's. */
  cumulative: number | null;
  /** Likely GPA of the newest semester, else today's. */
  semester: number | null;
  /** The newest semester's GPA with 100% on everything left, when it is still being graded. */
  semesterHigh: number | null;
  /** Today's cumulative credits and points, for what the remaining credits must average. */
  base: CumulativeBase;
  /** Credits left to graduate after this semester; null when credits to graduate aren't set. */
  creditsLeft: number | null;
  /** The scale's top points (4.00). */
  top: number;
}

/** Where the student stands against one GPA line, and what it takes. */
export function lineStatus(line: GpaLine, i: LineInputs): LineStatus {
  const semesterLine = line.scope === "semester";
  const value = semesterLine ? i.semester : i.cumulative;
  if (value === null) return { tone: "below", margin: null, note: "Shows once a course has a grade." };
  const margin = round2(value - line.minGpa);
  if (margin >= 0.1) return { tone: "safe", margin, note: `Safe by ${margin.toFixed(2)}.` };
  if (margin >= 0) return { tone: "close", margin, note: `On the line: ${margin.toFixed(2)} to spare.` };
  if (semesterLine) {
    return i.semesterHigh !== null && i.semesterHigh >= line.minGpa
      ? { tone: "reachable", margin, note: "Still possible this semester if the rest goes very well." }
      : { tone: "out", margin, note: "Out of reach this semester." };
  }
  if (i.creditsLeft === null || i.creditsLeft <= 0)
    return { tone: "below", margin, note: `${Math.abs(margin).toFixed(2)} below.` };
  const p = gpaPath(i.base, line.minGpa, i.creditsLeft, i.top);
  if (p.status === "out-of-reach") return { tone: "out", margin, note: "Out of reach with the credits left." };
  if (p.status === "reachable")
    return {
      tone: "reachable",
      margin,
      note: `Earn a ${p.needed.toFixed(2)} over your last ${i.creditsLeft} credits.`,
    };
  return { tone: "close", margin, note: "Within reach." };
}

// ---------------------------------------------------------------------------
// Letter what-if
// ---------------------------------------------------------------------------

export interface WhatIfCourse {
  credits: number | null;
  /** The letter to count, or null to leave the course out (pass/fail, nothing graded). */
  letter: string | null;
}

/** The semester GPA and the cumulative GPA (on top of `before`) with each course at the letter given. */
export function whatIfGpa(
  courses: readonly WhatIfCourse[],
  rows: readonly GradeScaleRow[],
  before: { credits: number; qualityPoints: number },
): { semester: number | null; cumulative: number | null } {
  let credits = 0;
  let points = 0;
  for (const c of courses) {
    if (!c.credits || !c.letter) continue;
    const p = pointsFor(rows, c.letter);
    if (p === null) continue;
    credits += c.credits;
    points += p * c.credits;
  }
  const allCredits = credits + before.credits;
  return {
    semester: credits > 0 ? round2(points / credits) : null,
    cumulative: allCredits > 0 ? round2((points + before.qualityPoints) / allCredits) : null,
  };
}

// ---------------------------------------------------------------------------
// The scale's range
// ---------------------------------------------------------------------------

/**
 * The GPA range to draw: fitted around the figures that matter (now, likely, low, high, goals) with a little room, and
 * widened to take in any line close to them. Rounded to tenths, inside 0 to `top`. Ticks every 0.1, 0.2 or 0.5.
 */
export function scaleDomain(
  core: readonly (number | null)[],
  lines: readonly number[],
  top: number,
): { lo: number; hi: number; ticks: number[] } {
  const values = core.filter((v): v is number => v !== null);
  if (values.length === 0) return { lo: 0, hi: top, ticks: [0, 1, 2, 3, top].filter((t) => t <= top) };
  const min = Math.min(...values);
  const max = Math.max(...values);
  let lo = min - 0.1;
  let hi = max + 0.1;
  for (const l of lines) {
    if (l < min - 0.4 || l > max + 0.4) continue;
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  lo = Math.max(0, Math.floor(lo * 10 + 1e-6) / 10);
  hi = Math.min(top, Math.ceil(hi * 10 - 1e-6) / 10);
  if (hi - lo < 0.4) {
    const mid = (hi + lo) / 2;
    lo = Math.max(0, Math.round((mid - 0.2) * 10) / 10);
    hi = Math.min(top, Math.round((mid + 0.2) * 10) / 10);
  }
  const span = hi - lo;
  const step = span <= 0.6 ? 0.1 : span <= 1.2 ? 0.2 : 0.5;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + 1e-9; t += step) ticks.push(round2(t));
  return { lo, hi, ticks };
}
