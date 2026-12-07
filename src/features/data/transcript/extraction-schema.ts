/**
 * The shape Gemini returns when reading a transcript. It is sent to the API as a structured-output schema, so the
 * response always parses; the values stay unverified until the student reviews and applies them.
 *
 * There is deliberately no field for a student ID, birth date or name: Gemini is never asked for them.
 */

import { z } from "zod";
import { TRANSCRIPT_GRADE_TYPES } from "./types";

const totals = z
  .object({
    creditsEarned: z.number().nullable(),
    gradePoints: z.number().nullable(),
    gpaCredits: z.number().nullable(),
    gpa: z.number().nullable(),
  })
  .nullable()
  .describe("The totals row exactly as printed, or null when the transcript prints none.");

export const TranscriptExtractionSchema = z.object({
  program: z.string().nullable().describe("The program or major line from the header, e.g. 'Undergraduate', or null."),
  terms: z.array(
    z.object({
      name: z.string().describe("The term as printed, e.g. 'Fall 2024' or 'Summer 2024'."),
      courses: z.array(
        z.object({
          code: z.string().describe("The course code as printed, e.g. 'ACC 1000'."),
          title: z.string().describe("The course title as printed."),
          grade: z
            .string()
            .nullable()
            .describe("The grade as printed ('A-', 'P', 'W', 'In Progress', 'TR'), or null if the column is empty."),
          gradeType: z.enum(TRANSCRIPT_GRADE_TYPES),
          credits: z.number().describe("The credits column as printed (may be fractional)."),
          gradePoints: z.number().nullable().describe("The grade points column as printed, or null."),
          sourceLine: z
            .string()
            .describe("The row's own text as printed (course, title, grade, credits, grade points). Nothing else."),
        }),
      ),
      periodTotals: totals,
      cumulativeTotals: totals,
    }),
  ),
  warnings: z.array(z.string()).describe("Anything unclear that the student should double-check."),
});

export type TranscriptExtraction = z.infer<typeof TranscriptExtractionSchema>;
