/**
 * The shape Gemini returns when reading a syllabus. It is sent to the API as
 * a structured-output schema, so the response is guaranteed to parse; the
 * values are still unverified until the student confirms them on the review
 * screen.
 *
 * Everything the syllabus doesn't state is null rather than guessed.
 */

import { z } from "zod";
import { WEEKDAYS } from "@/shared/lib/dates";
import { KEY_DATE_TYPES } from "@/shared/db/schema";

const quote = z
  .string()
  .nullable()
  .describe("A short verbatim quote (under ~25 words) from the syllabus that supports this item, or null.");

export const ExtractedDateSchema = z.object({
  date: z
    .string()
    .nullable()
    .describe(
      "YYYY-MM-DD when the syllabus gives a calendar date. Infer a missing year from the term. Null otherwise.",
    ),
  time: z.string().nullable().describe("24-hour HH:MM when a time is stated, else null."),
  week: z
    .number()
    .int()
    .nullable()
    .describe("Week number when the date is only given relative to the term (e.g. 'Week 7'), else null."),
  weekday: z.enum(WEEKDAYS).nullable().describe("Day of week for a week-relative date, if stated."),
  text: z.string().nullable().describe("The date exactly as written in the syllabus."),
});

export const SyllabusExtractionSchema = z.object({
  course: z.object({
    code: z.string().nullable().describe("Course code, e.g. 'CHEM 201'."),
    name: z.string().nullable().describe("Course title, e.g. 'Organic Chemistry I'."),
    instructor: z.string().nullable(),
    term: z.string().nullable().describe("e.g. 'Fall 2026'."),
    termStartDate: z
      .string()
      .nullable()
      .describe("First day of classes as YYYY-MM-DD, if stated or clear from the schedule."),
  }),
  gradingMode: z
    .enum(["weighted", "points"])
    .describe(
      "'weighted' when categories are percentages of the final grade; 'points' when the grade is total points earned.",
    ),
  categories: z.array(
    z.object({
      name: z.string(),
      weightPercent: z
        .number()
        .nullable()
        .describe("Percent of the final grade (0–100). Null in points mode or if not stated."),
      dropLowest: z.number().int().describe("How many of the lowest scores in this category are dropped; 0 if none."),
      sourceQuote: quote,
    }),
  ),
  gradeScale: z
    .array(z.object({ letter: z.string(), minPercent: z.number() }))
    .describe("Letter-grade cutoffs if the syllabus states them, highest first; empty if not stated."),
  assignments: z.array(
    z.object({
      title: z.string(),
      category: z.string().nullable().describe("Exactly one of the category names above, or null if unclear."),
      due: ExtractedDateSchema,
      pointsPossible: z.number().nullable(),
      isExtraCredit: z.boolean(),
      sourceQuote: quote,
    }),
  ),
  keyDates: z.array(
    z.object({
      title: z.string(),
      type: z.enum(KEY_DATE_TYPES),
      date: ExtractedDateSchema,
      sourceQuote: quote,
    }),
  ),
  rules: z.array(
    z.object({
      description: z.string().describe("Plain-language statement of the rule."),
      sourceQuote: quote,
    }),
  ),
  warnings: z.array(z.string()).describe("Anything ambiguous the student should double-check."),
});

export type ExtractedDate = z.infer<typeof ExtractedDateSchema>;
export type SyllabusExtraction = z.infer<typeof SyllabusExtractionSchema>;
