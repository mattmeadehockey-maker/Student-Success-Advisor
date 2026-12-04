/**
 * Grade scale and GPA. A student's scale lists, for each letter, the lowest percent that earns it and the
 * GPA points it is worth. The defaults are Babson College's undergraduate scale (A 4.00 down to F 0.00, with
 * the percent cutoffs this app has always used). A course whose syllabus gave its own letter cutoffs keeps
 * them; the student's scale is used for every other course, and its points turn any letter into GPA.
 *
 * GPA is credit-weighted: sum of (credits × points) over sum of credits, rounded to hundredths. Pass/fail
 * courses, courses with no credits entered and courses with no grade yet are left out.
 */

import { DEFAULT_GRADE_SCALE, isPassTarget, type GradeScaleEntry } from "@/lib/grades";

export interface GradeScaleRow {
  letter: string;
  minPercent: number;
  points: number;
}

/** Babson College undergraduate quality points (catalog: "Grading System"). */
const BABSON_POINTS: Record<string, number> = {
  A: 4,
  "A-": 3.67,
  "B+": 3.33,
  B: 3,
  "B-": 2.67,
  "C+": 2.33,
  C: 2,
  "C-": 1.67,
  "D+": 1.33,
  D: 1,
  "D-": 0.67,
  F: 0,
};

export const DEFAULT_SCALE_ROWS: readonly GradeScaleRow[] = DEFAULT_GRADE_SCALE.map((e) => ({
  letter: e.letter,
  minPercent: e.minPercent,
  points: BABSON_POINTS[e.letter] ?? 0,
}));

export const MAX_SCALE_ROWS = 30;
export const MAX_CREDITS = 12;
export const MAX_PRIOR_CREDITS = 400;
export const MAX_GPA = 6;

export type ScaleCheck = { ok: true; rows: GradeScaleRow[] } | { ok: false; message: string };

/** Checks a scale typed in Settings and returns it sorted from the highest cutoff down. */
export function checkGradeScale(input: unknown): ScaleCheck {
  if (!Array.isArray(input) || input.length < 2) return { ok: false, message: "Add at least two letter grades." };
  if (input.length > MAX_SCALE_ROWS) return { ok: false, message: `Use ${MAX_SCALE_ROWS} letter grades or fewer.` };

  const rows: GradeScaleRow[] = [];
  const letters = new Set<string>();
  const cutoffs = new Set<number>();
  for (const [i, raw] of input.entries()) {
    const n = i + 1;
    const r = (raw ?? {}) as Record<string, unknown>;
    const letter = typeof r.letter === "string" ? r.letter.trim() : "";
    if (!letter || letter.length > 4) return { ok: false, message: `Row ${n}: the letter must be 1 to 4 characters.` };
    if (letters.has(letter.toLowerCase())) return { ok: false, message: `Row ${n}: ${letter} is listed twice.` };
    letters.add(letter.toLowerCase());

    const minPercent = typeof r.minPercent === "number" ? r.minPercent : Number.NaN;
    if (!Number.isFinite(minPercent) || minPercent < 0 || minPercent > 100)
      return { ok: false, message: `${letter}: the lowest percent must be 0 to 100.` };
    if (cutoffs.has(minPercent))
      return { ok: false, message: `${letter}: another letter already starts at ${minPercent}%.` };
    cutoffs.add(minPercent);

    const points = typeof r.points === "number" ? r.points : Number.NaN;
    if (!Number.isFinite(points) || points < 0 || points > 6)
      return { ok: false, message: `${letter}: GPA points must be 0 to 6.` };

    rows.push({ letter, minPercent, points });
  }
  if (!cutoffs.has(0))
    return { ok: false, message: "The lowest letter must start at 0%, so every grade gets a letter." };
  return { ok: true, rows: rows.sort((a, b) => b.minPercent - a.minPercent) };
}

/** Rows as a percent-to-letter scale for the grade engine. */
export function toLetterScale(rows: readonly GradeScaleRow[]): GradeScaleEntry[] {
  return rows.map((r) => ({ letter: r.letter, minPercent: r.minPercent }));
}

/** GPA points for a letter; an "A+" with no row of its own counts as "A". Null if the scale can't say. */
export function pointsFor(rows: readonly GradeScaleRow[], letter: string): number | null {
  const exact = rows.find((r) => r.letter === letter);
  if (exact) return exact.points;
  if (letter.endsWith("+")) return rows.find((r) => r.letter === letter.slice(0, -1))?.points ?? null;
  return null;
}

/** Parses a credits field: whole number 1 to MAX_CREDITS, or empty for "not set". */
export function parseCredits(raw: unknown): number | null | "invalid" {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return null;
  if (!/^\d{1,2}$/.test(text)) return "invalid";
  const n = Number(text);
  return n >= 1 && n <= MAX_CREDITS ? n : "invalid";
}

/** Parses the "earlier grades" pair. Both blank clears it; otherwise both are needed. */
export function parsePriorGpa(
  gpaRaw: unknown,
  creditsRaw: unknown,
): { ok: true; prior: PriorGpa | null } | { ok: false; message: string } {
  const gpaText = typeof gpaRaw === "string" ? gpaRaw.trim() : "";
  const creditsText = typeof creditsRaw === "string" ? creditsRaw.trim() : "";
  if (!gpaText && !creditsText) return { ok: true, prior: null };
  if (!gpaText || !creditsText)
    return { ok: false, message: "Enter both the GPA and the number of graded credits, or leave both empty." };
  const gpa = Number(gpaText);
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(gpaText) || !(gpa >= 0 && gpa <= MAX_GPA))
    return { ok: false, message: `GPA must be a number from 0 to ${MAX_GPA}.` };
  if (!/^\d{1,3}$/.test(creditsText) || Number(creditsText) < 1 || Number(creditsText) > MAX_PRIOR_CREDITS)
    return { ok: false, message: `Graded credits must be a whole number from 1 to ${MAX_PRIOR_CREDITS}.` };
  return { ok: true, prior: { gpa, credits: Number(creditsText) } };
}

/** A cumulative GPA from before the courses tracked here, and the graded credits behind it. */
export interface PriorGpa {
  gpa: number;
  credits: number;
}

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
): { latest: SemesterGpa | null; cumulative: GpaResult } {
  const newest = semesters.find((s) => s.courses.length > 0);
  return {
    latest: newest ? { semesterId: newest.id, name: newest.name, result: computeGpa(newest.courses, rows) } : null,
    cumulative: computeGpa([...semesters.flatMap((s) => s.courses), ...loose], rows, prior),
  };
}
