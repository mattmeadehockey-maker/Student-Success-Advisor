/**
 * Statistics across the whole college career: one entry per term, oldest first, built from the transcript's past
 * terms and the app's own semesters. The GPA maths is src/lib/gpa.ts; this file only lines terms up and adds them.
 *
 * A term that is on the transcript counts through its transcript rows (with the student's choices applied). A
 * semester in the app that matches a transcript term (same season and year) is that same term, so it is never
 * counted twice; app courses the transcript does not list still count. A semester that is only in the app counts at
 * today's standings. A transcript term with every course still in progress is the current term, which the app
 * already covers.
 */

import {
  computeGpa,
  effectiveRow,
  transcriptTotals,
  type GpaCourse,
  type GradeScaleRow,
  type HistoryRow,
  type HistorySummary,
} from "@/shared/gpa";
import { termKeyOf } from "@/features/data/transcript/terms";
import { BEST_SEMESTER_MIN_CREDITS } from "@/shared/config";

export interface HistoryTermInput {
  id: string;
  name: string;
  termKey: string | null;
  sortKey: number;
  rows: readonly HistoryRow[];
}

export interface AppTermInput {
  id: string;
  name: string;
  /** The semester's courses at today's standings (display labels are fine here; only ids are matched). */
  courses: readonly (GpaCourse & { term?: string })[];
}

export interface CareerTerm {
  key: string;
  name: string;
  /** "transcript" when the term's grades come from the transcript, "app" when only from today's standings. */
  source: "transcript" | "app";
  /** Still being taken: its numbers are today's standings, not final. */
  inProgress: boolean;
  /** The term's own GPA; null when nothing in it counts. */
  gpa: number | null;
  /** Credits that went into the GPA. */
  gpaCredits: number;
  /** Credits earned (transcript terms only). */
  creditsEarned: number;
  courseCount: number;
  /** The GPA after this term and every earlier one. */
  cumulativeGpa: number | null;
  cumulativeCredits: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Every term of the career, oldest first, with the cumulative GPA after each. */
export function careerTerms(input: {
  history: readonly HistoryTermInput[];
  app: readonly AppTermInput[];
  scale: readonly GradeScaleRow[];
  /** The history's summary, for the app courses it already counts. */
  summary: HistorySummary | null;
}): CareerTerm[] {
  const { history, app, scale, summary } = input;
  const replaced = summary?.replacedCourseIds ?? new Set<string>();
  const keyOfApp = (t: AppTermInput) =>
    termKeyOf(t.name) ??
    termKeyOf(t.courses.find((c) => c.term)?.term) ?? { key: `app:${t.id}`, sort: Number.MAX_SAFE_INTEGER };

  type Raw = {
    key: string;
    sort: number;
    name: string;
    source: CareerTerm["source"];
    inProgress: boolean;
    quality: number;
    gpaCredits: number;
    earned: number;
    courses: number;
  };
  const byKey = new Map<string, Raw>();

  for (const t of history) {
    const done = t.rows.some((r) => r.gradeType !== "in-progress");
    if (!done) continue; // the current term: the app covers it
    const totals = transcriptTotals(t.rows.map(effectiveRow), scale);
    byKey.set(t.termKey ?? `t:${t.id}`, {
      key: t.termKey ?? `t:${t.id}`,
      sort: t.sortKey,
      name: t.name,
      source: "transcript",
      inProgress: false,
      quality: totals.gradePoints,
      gpaCredits: totals.gpaCredits,
      earned: totals.creditsEarned,
      courses: t.rows.length,
    });
  }

  for (const t of app) {
    const k = keyOfApp(t);
    const counting = t.courses.filter((c) => !replaced.has(c.id));
    const result = computeGpa(counting, scale);
    const existing = byKey.get(k.key);
    if (existing) {
      // The same term: app courses the transcript doesn't list still count.
      existing.quality += result.qualityPoints;
      existing.gpaCredits += result.credits;
      existing.courses += counting.length;
    } else if (result.credits > 0 || counting.length > 0) {
      byKey.set(k.key, {
        key: k.key,
        sort: k.sort,
        name: t.name,
        source: "app",
        inProgress: true,
        quality: result.qualityPoints,
        gpaCredits: result.credits,
        earned: 0,
        courses: counting.length,
      });
    }
  }

  let quality = 0;
  let credits = 0;
  return [...byKey.values()]
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
    .map((r) => {
      quality += r.quality;
      credits += r.gpaCredits;
      return {
        key: r.key,
        name: r.name,
        source: r.source,
        inProgress: r.inProgress,
        gpa: r.gpaCredits > 0 ? round2(r.quality / r.gpaCredits) : null,
        gpaCredits: round2(r.gpaCredits),
        creditsEarned: round2(r.earned),
        courseCount: r.courses,
        cumulativeGpa: credits > 0 ? round2(quality / credits) : null,
        cumulativeCredits: round2(credits),
      };
    });
}

export interface CareerSummary {
  terms: number;
  /** GPA over every term, as of today. */
  cumulativeGpa: number | null;
  /** Credits earned on the transcript; null without one. */
  creditsEarned: number | null;
  best: { name: string; gpa: number } | null;
  worst: { name: string; gpa: number } | null;
  /** Counts of each letter across the transcript's graded courses, best first. */
  letters: { letter: string; count: number }[];
  /** Withdrawals, incompletes and repeats on the transcript. */
  withdrawals: number;
  incompletes: number;
  repeats: number;
  takeaway: string | null;
}

/** Totals for the career: GPA, credits, best and weakest term, letter counts, and one plain sentence. */
export function careerSummary(
  terms: readonly CareerTerm[],
  rows: readonly HistoryRow[],
  scale: readonly GradeScaleRow[],
): CareerSummary {
  const scored = terms.filter((t) => t.gpa !== null && t.gpaCredits >= BEST_SEMESTER_MIN_CREDITS && !t.inProgress);
  const best = scored.reduce<CareerTerm | null>((b, t) => (b === null || t.gpa! > b.gpa! ? t : b), null);
  const worst = scored.reduce<CareerTerm | null>((w, t) => (w === null || t.gpa! < w.gpa! ? t : w), null);

  const counts = new Map<string, number>();
  for (const r of rows.map(effectiveRow)) {
    if (r.gradeType === "letter" && r.grade) counts.set(r.grade, (counts.get(r.grade) ?? 0) + 1);
  }
  const order = new Map(scale.map((s, i) => [s.letter, i]));
  const letters = [...counts]
    .map(([letter, count]) => ({ letter, count }))
    .sort((a, b) => (order.get(a.letter) ?? 99) - (order.get(b.letter) ?? 99));

  const last = terms.at(-1) ?? null;
  const first = scored[0] ?? null;
  const latest = [...scored].reverse()[0] ?? null;
  let takeaway: string | null = null;
  if (best && worst && scored.length >= 2) {
    takeaway =
      best.name === worst.name
        ? null
        : `Your best semester was ${best.name} (${best.gpa!.toFixed(2)}) and your lowest was ${worst.name} (${worst.gpa!.toFixed(2)}).`;
    if (first && latest && first.name !== latest.name) {
      const change = round2(latest.gpa! - first.gpa!);
      const trend =
        change === 0
          ? `Your semester GPA is about where it started (${first.gpa!.toFixed(2)}).`
          : `Your semester GPA moved from ${first.gpa!.toFixed(2)} in ${first.name} to ${latest.gpa!.toFixed(2)} in ${latest.name}.`;
      takeaway = takeaway ? `${takeaway} ${trend}` : trend;
    }
  }
  return {
    terms: terms.length,
    cumulativeGpa: last?.cumulativeGpa ?? null,
    creditsEarned: rows.length > 0 ? transcriptTotalsEarned(rows, scale) : null,
    best: best ? { name: best.name, gpa: best.gpa! } : null,
    worst: worst ? { name: worst.name, gpa: worst.gpa! } : null,
    letters,
    withdrawals: rows.filter((r) => r.gradeType === "withdrawal").length,
    incompletes: rows.filter((r) => r.gradeType === "incomplete").length,
    repeats: rows.filter((r) => r.gradeType === "repeated").length,
    takeaway,
  };
}

function transcriptTotalsEarned(rows: readonly HistoryRow[], scale: readonly GradeScaleRow[]): number {
  return transcriptTotals(rows.map(effectiveRow), scale).creditsEarned;
}
