/**
 * Plain constants and shapes for degree progress (a Workday "Academic Progress" report). No imports beyond zod, so
 * the database schema, the reader, the Gradebook tab and the Advisor can all share them.
 *
 * There is deliberately no field for a student ID, birth date or name: the reader is never asked for them.
 */

import { z } from "zod";

export const REQUIREMENT_STATUSES = ["satisfied", "in-progress", "not-satisfied", "unknown"] as const;
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number];

export const REQUIREMENT_STATUS_LABELS: Record<RequirementStatus, string> = {
  satisfied: "Done",
  "in-progress": "In progress",
  "not-satisfied": "Still needed",
  unknown: "Not sure",
};

export const COURSE_USE_STATUSES = ["completed", "in-progress", "planned"] as const;

export const DEGREE_REPORT_STATUSES = ["extracting", "ready", "failed"] as const;

const nullableNumber = z.number().nullable();

export const DegreeProgressSchema = z.object({
  program: z
    .string()
    .nullable()
    .describe("The program of study as printed (e.g. 'Business Administration - BS'), or null."),
  catalogYear: z.string().nullable().describe("The catalog or academic year the report applies, as printed, or null."),
  reportDate: z.string().nullable().describe("The date the report was run, as printed, or null."),
  expectedGraduation: z
    .string()
    .nullable()
    .describe(
      "The expected or anticipated graduation date or term, only if the report prints one, as printed, or null.",
    ),
  totals: z
    .object({
      creditsRequired: nullableNumber,
      creditsCompleted: nullableNumber,
      creditsInProgress: nullableNumber,
    })
    .nullable()
    .describe("Credit totals for the whole program, only if the report prints them."),
  requirements: z.array(
    z.object({
      group: z
        .string()
        .nullable()
        .describe("The heading the requirement sits under (e.g. 'Foundation', 'Finance Concentration'), or null."),
      name: z.string().describe("The requirement's name as printed."),
      status: z.enum(REQUIREMENT_STATUSES),
      remaining: z
        .string()
        .nullable()
        .describe("What is still needed, as printed (e.g. '4 credits', '1 course'), or null when nothing is printed."),
      courses: z
        .array(
          z.object({
            code: z.string().describe("The course code as printed, e.g. 'FIN 3500'."),
            title: z.string().nullable(),
            term: z.string().nullable().describe("The academic period as printed, e.g. 'Fall 2025'."),
            grade: z.string().nullable(),
            credits: nullableNumber,
            status: z.enum(COURSE_USE_STATUSES),
          }),
        )
        .describe("The registrations the report counts toward this requirement."),
      sourceLine: z.string().describe("The requirement's own row as printed (name, status, remaining). Nothing else."),
    }),
  ),
  warnings: z.array(z.string()).describe("Anything unclear that the student should double-check."),
});

export type DegreeProgress = z.infer<typeof DegreeProgressSchema>;
export type DegreeRequirement = DegreeProgress["requirements"][number];
