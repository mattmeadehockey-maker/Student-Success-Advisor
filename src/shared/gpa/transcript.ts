/**
 * Owns transcript arithmetic: how each kind of transcript row counts (letter, pass/fail, withdrawal, transfer…),
 * adding rows up the way a registrar does, checking those totals against what the transcript printed, and turning
 * the saved history (with the student's keep-which-value choices) into an "earlier GPA" for ./gpa.ts.
 */

import type { TranscriptGradeType, TranscriptTotals } from "@/features/data/transcript/types";
import { pointsFor, type GradeScaleRow, type PriorGpa } from "./scale";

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
      ...(t.statedPeriod ? compareTotals("Semester", period, t.statedPeriod) : []),
      ...(t.statedCumulative ? compareTotals("Running total", cumulative, t.statedCumulative) : []),
    ];
    return { name: t.name, period, cumulative, differences, compared: !!(t.statedPeriod || t.statedCumulative) };
  });
}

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
