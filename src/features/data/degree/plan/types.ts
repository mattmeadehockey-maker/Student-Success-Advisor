/**
 * The degree plan: courses placed into each remaining term to graduation. The AI drafts it (PlanDraftSchema is what
 * Gemini must return); the student then moves, removes and adds courses, and the stored plan (DegreePlan) keeps both.
 */

import { z } from "zod";

/** Credits a student may aim for each term (Babson's full load is 16). */
export const MIN_CREDITS_PER_TERM = 4;
export const MAX_CREDITS_PER_TERM = 24;
export const DEFAULT_CREDITS_PER_TERM = 16;
/** Below this a term is part-time; above HEAVY_TERM it is an overload. */
export const FULL_TIME_CREDITS = 12;
export const HEAVY_TERM_CREDITS = 20;

const PlannedCourseDraftSchema = z.object({
  code: z
    .string()
    .nullable()
    .describe('Course code as in the catalog, e.g. "FIN 3520". null when only a kind of course is known.'),
  title: z.string().describe('Course title, or what to pick when code is null ("Advanced Liberal Arts elective").'),
  credits: z.number().describe("Credits for the course."),
  fills: z
    .array(z.string())
    .describe(
      "Exact names of the open requirements this course counts toward (more than one when the report shows a course counting twice); empty for a free elective.",
    ),
  why: z.string().describe("One short sentence: why this course, in this term."),
});

export const PlanDraftSchema = z.object({
  terms: z.array(
    z.object({
      term: z.string().describe('One of the terms given, exactly as written, e.g. "Fall 2027".'),
      courses: z.array(PlannedCourseDraftSchema),
    }),
  ),
  uncovered: z
    .array(z.object({ requirement: z.string(), reason: z.string() }))
    .describe("Open requirements the plan could not cover, with why."),
  notes: z.array(z.string()).describe("Short cautions for the student, e.g. a prerequisite or an unknown offering."),
});
export type PlanDraft = z.infer<typeof PlanDraftSchema>;

export interface PlannedCourse {
  id: string;
  code: string | null;
  title: string;
  credits: number;
  /** Requirement names this course counts toward; empty for a free elective. */
  fills: string[];
  why: string | null;
  addedBy: "ai" | "student";
}

export interface PlanTerm {
  term: string;
  courses: PlannedCourse[];
}

/** What is stored per student. */
export interface DegreePlan {
  gradTerm: string;
  creditsPerTerm: number;
  /** ISO time of the AI draft. */
  draftedAt: string;
  /** The degree report the draft was made from. */
  reportId: string;
  model: string;
  terms: PlanTerm[];
  uncovered: { requirement: string; reason: string }[];
  notes: string[];
}
