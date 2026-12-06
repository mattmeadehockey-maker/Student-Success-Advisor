/**
 * The editable draft of a transcript: what the review screen shows and what the student applies. It is built from
 * Claude's reading (or starts empty for manual entry), validated here, and checked against the totals the
 * transcript printed. This file holds no database or server code, so the review screen can run the same checks
 * live as the student edits.
 */

import { z } from "zod";
import {
  checkTranscriptTotals,
  defaultCreditsEarned,
  gradeTypeFor,
  pointsFor,
  type GradeScaleRow,
  type TermTotalsCheck,
} from "@/shared/gpa";
import type { TranscriptExtraction } from "./extraction-schema";
import { normalizeCode, scrubPersonal, termKeyOf, titleCase } from "./terms";
import { TRANSCRIPT_GRADE_TYPES, type TranscriptGradeType } from "./types";

export const MAX_TERMS = 60;
export const MAX_COURSES_PER_TERM = 40;
export const MAX_CREDITS_PER_COURSE = 30;

const num = (max: number) => z.number().finite().min(0).max(max);
const totalsSchema = z
  .object({
    creditsEarned: num(1000).nullable(),
    gradePoints: num(5000).nullable(),
    gpaCredits: num(1000).nullable(),
    gpa: num(6).nullable(),
  })
  .nullable();

export const DraftCourseSchema = z.object({
  code: z.string().trim().min(1, "Every course needs a code.").max(24),
  title: z.string().trim().min(1, "Every course needs a title.").max(120),
  grade: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .transform((g) => (g === "" ? null : g)),
  gradeType: z.enum(TRANSCRIPT_GRADE_TYPES),
  creditsAttempted: num(MAX_CREDITS_PER_COURSE),
  creditsEarned: num(MAX_CREDITS_PER_COURSE),
  gradePoints: num(300).nullable(),
  sourceLine: z.string().max(300).nullable(),
});

export const DraftTermSchema = z.object({
  name: z.string().trim().min(1, "Every semester needs a name.").max(40),
  statedPeriod: totalsSchema,
  statedCumulative: totalsSchema,
  courses: z.array(DraftCourseSchema).max(MAX_COURSES_PER_TERM),
});

export const TranscriptDraftSchema = z.object({
  program: z.string().trim().max(120).nullable(),
  terms: z.array(DraftTermSchema).max(MAX_TERMS),
});

export type TranscriptDraft = z.infer<typeof TranscriptDraftSchema>;
export type DraftTerm = z.infer<typeof DraftTermSchema>;
export type DraftCourse = z.infer<typeof DraftCourseSchema>;

export const EMPTY_DRAFT: TranscriptDraft = { program: null, terms: [] };

/** Claude's reading turned into a draft: titles in title case, personal details scrubbed, terms oldest first. */
export function extractionToDraft(extraction: TranscriptExtraction): TranscriptDraft {
  const terms: DraftTerm[] = extraction.terms.map((t) => ({
    name: scrubPersonal(t.name).slice(0, 40) || "Term",
    statedPeriod: t.periodTotals,
    statedCumulative: t.cumulativeTotals,
    courses: t.courses.slice(0, MAX_COURSES_PER_TERM).map((c) => {
      const printed = gradeTypeFor(c.grade);
      // Trust Claude's type, except where the printed grade plainly means something else (a "W" is never a letter).
      const gradeType: TranscriptGradeType = c.gradeType === "letter" && printed !== "letter" ? printed : c.gradeType;
      const credits = clamp(c.credits, 0, MAX_CREDITS_PER_COURSE);
      return {
        code: scrubPersonal(c.code).slice(0, 24) || "Course",
        title: titleCase(scrubPersonal(c.title)).slice(0, 120) || "Untitled",
        grade: gradeType === "in-progress" ? null : c.grade ? c.grade.trim().slice(0, 20) : null,
        gradeType,
        creditsAttempted: credits,
        creditsEarned: defaultCreditsEarned(gradeType, c.grade, credits),
        gradePoints: c.gradePoints === null ? null : clamp(c.gradePoints, 0, 300),
        sourceLine: c.sourceLine ? scrubPersonal(c.sourceLine).slice(0, 300) : null,
      };
    }),
  }));
  return {
    program: extraction.program ? scrubPersonal(extraction.program).slice(0, 120) : null,
    terms: sortTerms(terms),
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : lo;
}

/** Oldest term first; a block with no season and year (such as transfer credit) goes before the rest. */
export function sortTerms<T extends { name: string }>(terms: readonly T[]): T[] {
  return terms
    .map((t, i) => ({ t, i, sort: termKeyOf(t.name)?.sort ?? 0 }))
    .sort((a, b) => a.sort - b.sort || a.i - b.i)
    .map((x) => x.t);
}

export interface RepeatCandidate {
  code: string;
  terms: string[];
}

export interface DraftCheck {
  /** Problems that stop the transcript being applied. */
  errors: string[];
  /** Things worth a look that don't stop anything. */
  notes: string[];
  /** One entry per term, in the draft's order, with the recomputed totals and any differences. */
  terms: TermTotalsCheck[];
  /** Courses that appear in more than one term and may be a retake. */
  repeats: RepeatCandidate[];
}

/** Validates a draft against the student's grade scale and recomputes its totals. Pure: safe to run in the browser. */
export function checkTranscriptDraft(draft: TranscriptDraft, scale: readonly GradeScaleRow[]): DraftCheck {
  const errors: string[] = [];
  const notes: string[] = [];
  if (draft.terms.length === 0) errors.push("Add at least one semester.");

  const seenTerms = new Set<string>();
  for (const t of draft.terms) {
    const key = t.name.trim().toLowerCase();
    if (seenTerms.has(key)) errors.push(`${t.name} is listed twice. Merge the two blocks into one.`);
    seenTerms.add(key);
    if (!termKeyOf(t.name))
      notes.push(`"${t.name}" has no season and year, so it can't be matched to a semester in the app.`);
    for (const c of t.courses) {
      if (c.gradeType === "letter" && (!c.grade || pointsFor(scale, c.grade) === null))
        errors.push(
          `${t.name}, ${c.code}: the grade "${c.grade ?? ""}" isn't on your grade scale. Fix the grade or choose another grade type.`,
        );
      if (c.creditsEarned > c.creditsAttempted && c.gradeType !== "transfer" && c.gradeType !== "ap-test")
        errors.push(`${t.name}, ${c.code}: credits earned can't be more than credits attempted.`);
    }
  }

  const termChecks = checkTranscriptTotals(
    draft.terms.map((t) => ({
      name: t.name,
      rows: t.courses,
      statedPeriod: t.statedPeriod,
      statedCumulative: t.statedCumulative,
    })),
    scale,
  );

  const byCode = new Map<string, { code: string; terms: string[] }>();
  for (const t of draft.terms)
    for (const c of t.courses) {
      if (c.gradeType === "repeated" || c.gradeType === "in-progress") continue;
      const k = normalizeCode(c.code);
      const e = byCode.get(k) ?? { code: c.code, terms: [] };
      e.terms.push(t.name);
      byCode.set(k, e);
    }
  const repeats = [...byCode.values()].filter((e) => e.terms.length > 1);
  return { errors, notes, terms: termChecks, repeats };
}
