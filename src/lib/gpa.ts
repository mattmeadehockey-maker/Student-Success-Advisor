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
import type { TranscriptGradeType, TranscriptTotals } from "@/lib/transcript/types";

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
  history: HistorySummary | null = null,
): { latest: SemesterGpa | null; cumulative: GpaResult; creditsEarned: number | null } {
  const newest = semesters.find((s) => s.courses.length > 0);
  return {
    latest: newest ? { semesterId: newest.id, name: newest.name, result: computeGpa(newest.courses, rows) } : null,
    cumulative: cumulativeGpa([...semesters.flatMap((s) => s.courses), ...loose], rows, prior, history),
    creditsEarned: history && history.rowCount > 0 ? history.totals.creditsEarned : null,
  };
}

// ---------------------------------------------------------------------------
// Transcript history
// ---------------------------------------------------------------------------

export type { TranscriptGradeType };

/** A letter-graded or otherwise recorded course from a transcript (a past term). */
export interface TranscriptRow {
  code: string;
  grade: string | null;
  gradeType: TranscriptGradeType;
  creditsAttempted: number;
  creditsEarned: number;
}

/** What one transcript row adds to the totals. */
export interface RowEffect {
  /** Credits taken here and counted as attempted (letter, pass/fail, withdrawal, incomplete). */
  attempted: number;
  /** Credits earned toward the degree. */
  earned: number;
  /** Credits that go into the GPA. */
  gpaCredits: number;
  /** Credits times GPA points: the row's grade points. */
  qualityPoints: number;
  /** Set when a letter grade has no points on the scale, so the row can't count. */
  noPoints?: boolean;
}

const NONE: RowEffect = { attempted: 0, earned: 0, gpaCredits: 0, qualityPoints: 0 };

/**
 * How each kind of row counts (the scale choice and the rules are written up in docs/decisions.md):
 * - letter: attempted, earned (0 for an F), and in the GPA.
 * - pass/fail: attempted and earned, never in the GPA.
 * - withdrawal and incomplete: attempted, but earned nothing and not in the GPA.
 * - transfer and AP or test credit: earned only (they were not taken here), never in the GPA.
 * - in progress: counts toward nothing yet.
 * - repeated: an earlier try that a later one replaced. Counts toward nothing.
 */
export function transcriptRowEffect(row: TranscriptRow, rows: readonly GradeScaleRow[]): RowEffect {
  const attempted = Math.max(0, row.creditsAttempted);
  const earned = Math.max(0, row.creditsEarned);
  switch (row.gradeType) {
    case "letter": {
      const points = row.grade ? pointsFor(rows, row.grade) : null;
      if (points === null || attempted === 0) return { ...NONE, attempted, earned, noPoints: points === null };
      return { attempted, earned, gpaCredits: attempted, qualityPoints: points * attempted };
    }
    case "pass-fail":
    case "withdrawal":
    case "incomplete":
      return { ...NONE, attempted, earned: row.gradeType === "pass-fail" ? earned : 0 };
    case "transfer":
    case "ap-test":
      return { ...NONE, earned };
    default:
      return NONE; // in-progress, repeated
  }
}

/** The grade type a printed grade usually means. The student can change it in the review screen. */
export function gradeTypeFor(grade: string | null | undefined): TranscriptGradeType {
  const g = (grade ?? "").trim().toLowerCase().replace(/\./g, "");
  if (!g || g === "in progress" || g === "ip" || g === "inprogress") return "in-progress";
  if (g === "w" || g === "wd" || g === "withdrawn" || g === "withdrawal") return "withdrawal";
  if (g === "i" || g === "inc" || g === "incomplete") return "incomplete";
  if (["p", "pass", "np", "nc", "no pass", "s", "u", "cr", "nr", "pa"].includes(g)) return "pass-fail";
  if (g === "tr" || g === "transfer" || g === "t") return "transfer";
  if (g === "ap" || g === "ib" || g === "clep" || g === "test credit") return "ap-test";
  if (g === "r" || g === "repeat" || g === "repeated") return "repeated";
  return "letter";
}

const FAILING = new Set(["f", "np", "nc", "no pass", "u", "fail", "failed", "nr"]);

/** Credits earned when the transcript doesn't say: a pass earns the credits, a fail earns none. */
export function defaultCreditsEarned(type: TranscriptGradeType, grade: string | null, credits: number): number {
  const failed = FAILING.has((grade ?? "").trim().toLowerCase());
  switch (type) {
    case "letter":
    case "pass-fail":
      return failed ? 0 : credits;
    case "transfer":
    case "ap-test":
      return credits;
    default:
      return 0;
  }
}

export interface TranscriptTotalsResult {
  creditsAttempted: number;
  creditsEarned: number;
  gpaCredits: number;
  gradePoints: number;
  /** Rounded to hundredths; null when no credits count. */
  gpa: number | null;
  /** Letter-graded rows whose grade has no points on the scale (left out of the GPA). */
  noPoints: string[];
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Adds up transcript rows the way a registrar does, using the student's scale for grade points. */
export function transcriptTotals(
  rows: readonly TranscriptRow[],
  scale: readonly GradeScaleRow[],
): TranscriptTotalsResult {
  const out: TranscriptTotalsResult = {
    creditsAttempted: 0,
    creditsEarned: 0,
    gpaCredits: 0,
    gradePoints: 0,
    gpa: null,
    noPoints: [],
  };
  for (const r of rows) {
    const e = transcriptRowEffect(r, scale);
    out.creditsAttempted += e.attempted;
    out.creditsEarned += e.earned;
    out.gpaCredits += e.gpaCredits;
    out.gradePoints += e.qualityPoints;
    if (e.noPoints) out.noPoints.push(r.code);
  }
  out.gradePoints = round2(out.gradePoints);
  out.gpa = out.gpaCredits > 0 ? round2(out.gradePoints / out.gpaCredits) : null;
  return out;
}

/** A term as the totals check reads it. Terms must be listed oldest first. */
export interface TermForCheck {
  name: string;
  rows: readonly TranscriptRow[];
  statedPeriod: TranscriptTotals | null;
  statedCumulative: TranscriptTotals | null;
}

export interface TermTotalsCheck {
  name: string;
  /** What the rows of this term add up to. */
  period: TranscriptTotalsResult;
  /** What every row up to and including this term adds up to. */
  cumulative: TranscriptTotalsResult;
  /** One plain sentence for each number that differs from what the transcript printed. Empty when all match. */
  differences: string[];
  /** False when the transcript printed no totals for this term, so there was nothing to compare. */
  compared: boolean;
}

const CREDIT_TOLERANCE = 0.005;
const POINT_TOLERANCE = 0.05;
const GPA_TOLERANCE = 0.0101;

function compareTotals(label: string, computed: TranscriptTotalsResult, stated: TranscriptTotals): string[] {
  const out: string[] = [];
  const num = (n: number) => String(round2(n));
  const check = (what: string, said: number | null, got: number | null, tolerance: number) => {
    if (said === null || got === null) return;
    if (Math.abs(said - got) > tolerance)
      out.push(`${label} ${what}: the transcript says ${num(said)}, but the rows add up to ${num(got)}.`);
  };
  check("credits earned", stated.creditsEarned, computed.creditsEarned, CREDIT_TOLERANCE);
  check("GPA credits", stated.gpaCredits, computed.gpaCredits, CREDIT_TOLERANCE);
  check("grade points", stated.gradePoints, computed.gradePoints, POINT_TOLERANCE);
  check("GPA", stated.gpa, computed.gpa, GPA_TOLERANCE);
  return out;
}

/**
 * The self-check: recompute each term's period and running totals from its rows and compare them with the
 * totals the transcript printed. A term that doesn't match is flagged in the review step, not rejected.
 */
export function checkTranscriptTotals(
  terms: readonly TermForCheck[],
  scale: readonly GradeScaleRow[],
): TermTotalsCheck[] {
  const so_far: TranscriptRow[] = [];
  return terms.map((t) => {
    so_far.push(...t.rows);
    const period = transcriptTotals(t.rows, scale);
    const cumulative = transcriptTotals(so_far, scale);
    const differences = [
      ...(t.statedPeriod ? compareTotals("Term", period, t.statedPeriod) : []),
      ...(t.statedCumulative ? compareTotals("Running total", cumulative, t.statedCumulative) : []),
    ];
    return { name: t.name, period, cumulative, differences, compared: !!(t.statedPeriod || t.statedCumulative) };
  });
}

// ---------------------------------------------------------------------------
// Cumulative GPA and credits with transcript history
// ---------------------------------------------------------------------------

/** A saved transcript row with the student's decisions about it (see src/lib/transcript/crosscheck.ts). */
export interface HistoryRow extends TranscriptRow {
  /** The app course this row matched; that course is then counted once, through this row. */
  matchedCourseId: string | null;
  gradeChoice: "transcript" | "app" | null;
  gradeOverride: string | null;
  creditsChoice: "transcript" | "app" | null;
  creditsOverride: number | null;
}

/** The row as it counts: the app's grade or credits where the student chose to keep those instead of the transcript's. */
export function effectiveRow(row: HistoryRow): TranscriptRow {
  const gradeKept = row.gradeChoice === "app" && row.gradeOverride !== null;
  const creditsKept = row.creditsChoice === "app" && row.creditsOverride !== null;
  if (!gradeKept && !creditsKept) return row;
  const grade = gradeKept ? row.gradeOverride : row.grade;
  const creditsAttempted = creditsKept ? (row.creditsOverride as number) : row.creditsAttempted;
  return {
    code: row.code,
    grade,
    gradeType: row.gradeType,
    creditsAttempted,
    creditsEarned: defaultCreditsEarned(row.gradeType, grade, creditsAttempted),
  };
}

export interface HistorySummary {
  rowCount: number;
  /** What the history adds up to, using the student's scale. */
  totals: TranscriptTotalsResult;
  /** The history as an "earlier GPA" the rest of the GPA maths already knows how to blend in; null with no GPA credits. */
  prior: PriorGpa | null;
  /** App courses the history already counts, so the cumulative GPA must not count them again. */
  replacedCourseIds: ReadonlySet<string>;
}

export function summarizeHistory(rows: readonly HistoryRow[], scale: readonly GradeScaleRow[]): HistorySummary {
  const counted = rows.map(effectiveRow);
  const totals = transcriptTotals(counted, scale);
  return {
    rowCount: rows.length,
    totals,
    // Unrounded, so blending it back in gives exactly the registrar's quality points.
    prior: totals.gpaCredits > 0 ? { gpa: totals.gradePoints / totals.gpaCredits, credits: totals.gpaCredits } : null,
    // A row still in progress counts for nothing, so the app course it matches keeps counting on its own.
    replacedCourseIds: new Set(
      rows.filter((r) => r.matchedCourseId && r.gradeType !== "in-progress").map((r) => r.matchedCourseId as string),
    ),
  };
}

/** Courses without the ones the history already counts. */
export function withoutReplaced<T extends { id: string }>(courses: readonly T[], history: HistorySummary | null): T[] {
  return history ? courses.filter((c) => !history.replacedCourseIds.has(c.id)) : [...courses];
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
