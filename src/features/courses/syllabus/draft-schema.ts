/**
 * Validates the draft the review screen sends back on confirm. The client is
 * untrusted: this checks shape and bounds, checkDraft checks the content, and
 * the confirm action checks ownership of the doc and course.
 */

import { z } from "zod";
import { WEEKDAYS } from "@/shared/lib/dates";
import type { SyllabusDraft } from "./draft";

const text = (max: number) => z.string().max(max);
const quote = text(2000).nullable();
const DraftDateSchema = z.object({
  date: text(10).nullable(),
  time: text(5).nullable(),
  relative: z.object({ week: z.number().int().min(1).max(30), weekday: z.enum(WEEKDAYS).nullable() }).nullable(),
  text: text(500).nullable(),
  edited: z.boolean(),
});
const key = text(40);

export const SyllabusDraftSchema = z.object({
  courseId: z.string().max(64).nullable(),
  course: z.object({
    code: text(40),
    name: text(200),
    instructor: text(200),
    term: text(60),
    termStartDate: text(10),
    targetGrade: text(8),
    passingPercent: z.number().finite().min(0).max(100).nullable(),
  }),
  gradingMode: z.enum(["weighted", "points"]),
  categories: z
    .array(
      z.object({
        key,
        name: text(120),
        weight: z.number().finite().nullable(),
        dropLowest: z.number().int().min(0).max(50),
        quote,
        existingId: z.string().max(64).nullable(),
        include: z.boolean(),
      }),
    )
    .max(50),
  useScale: z.boolean(),
  gradeScale: z.array(z.object({ letter: text(8), minPercent: z.number().finite() })).max(30),
  assignments: z
    .array(
      z.object({
        key,
        title: text(200),
        categoryKey: key.nullable(),
        due: DraftDateSchema,
        points: z.number().finite().nullable(),
        isExtraCredit: z.boolean(),
        quote,
        existingId: z.string().max(64).nullable(),
        include: z.boolean(),
      }),
    )
    .max(500),
  refile: z
    .array(
      z.object({
        assignmentId: z.string().max(64),
        title: text(200),
        points: z.number().finite(),
        score: z.number().finite().nullable(),
        fromCategory: text(120).nullable(),
        categoryKey: key.nullable(),
      }),
    )
    .max(500),
  keyDates: z
    .array(
      z.object({
        key,
        title: text(200),
        type: z.enum(["exam", "no-class", "other"]),
        date: DraftDateSchema,
        quote,
        existing: z.boolean(),
        include: z.boolean(),
      }),
    )
    .max(200),
  rules: z
    .array(z.object({ key, description: text(1000), quote, existing: z.boolean(), include: z.boolean() }))
    .max(50),
  warnings: z.array(text(1000)).max(50),
}) satisfies z.ZodType<SyllabusDraft>;
