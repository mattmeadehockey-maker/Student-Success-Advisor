/**
 * Canvas REST API shapes this app reads, validated with zod.
 *
 * Only the fields used are declared; anything else Canvas sends is ignored.
 * Canvas ids arrive as numbers (or strings with the string-ids header), and
 * are normalized to strings.
 */

import { z } from "zod";

const canvasId = z.union([z.number(), z.string()]).transform(String);
const nullableNumber = z
  .number()
  .nullable()
  .optional()
  .transform((v) => v ?? null);
const nullableString = z
  .string()
  .nullable()
  .optional()
  .transform((v) => v ?? null);

export const CanvasEnrollmentSchema = z.object({
  type: z.string(),
  enrollment_state: nullableString,
  computed_current_score: nullableNumber,
  computed_final_score: nullableNumber,
});

export const CanvasCourseSchema = z.object({
  id: canvasId,
  name: z.string().optional(),
  course_code: nullableString,
  start_at: nullableString,
  apply_assignment_group_weights: z
    .boolean()
    .optional()
    .transform((v) => v ?? false),
  /** Courses the student can no longer open come back with only id + this flag. */
  access_restricted_by_date: z.boolean().optional(),
  term: z
    .object({ name: nullableString, start_at: nullableString })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  enrollments: z
    .array(CanvasEnrollmentSchema)
    .optional()
    .transform((v) => v ?? []),
});

export const CanvasSubmissionSchema = z.object({
  score: nullableNumber,
  submitted_at: nullableString,
  graded_at: nullableString,
  workflow_state: nullableString,
  excused: z
    .boolean()
    .nullable()
    .optional()
    .transform((v) => v ?? false),
  missing: z
    .boolean()
    .nullable()
    .optional()
    .transform((v) => v ?? false),
  /** 0 when on time; the late penalty (in points) is set only when the course has a late policy. */
  seconds_late: nullableNumber,
  points_deducted: nullableNumber,
});

/** Class score statistics, in the assignment's points. Canvas sends them only when the instructor allows. */
export const CanvasScoreStatisticsSchema = z.object({
  min: nullableNumber,
  max: nullableNumber,
  mean: nullableNumber,
  median: nullableNumber,
  lower_q: nullableNumber,
  upper_q: nullableNumber,
});

export const CanvasAssignmentSchema = z.object({
  id: canvasId,
  name: z.string(),
  due_at: nullableString,
  points_possible: nullableNumber,
  assignment_group_id: canvasId
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  omit_from_final_grade: z
    .boolean()
    .optional()
    .transform((v) => v ?? false),
  grading_type: nullableString,
  published: z
    .boolean()
    .optional()
    .transform((v) => v ?? true),
  submission: CanvasSubmissionSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
  score_statistics: CanvasScoreStatisticsSchema.nullable()
    .optional()
    .transform((v) => v ?? null),
});

export const CanvasAssignmentGroupSchema = z.object({
  id: canvasId,
  name: z.string(),
  position: nullableNumber,
  group_weight: nullableNumber,
  rules: z
    .object({
      drop_lowest: nullableNumber,
      drop_highest: nullableNumber,
      never_drop: z
        .array(canvasId)
        .nullable()
        .optional()
        .transform((v) => v ?? []),
    })
    .nullable()
    .optional()
    .transform((v) => ({
      drop_lowest: v?.drop_lowest ?? 0,
      drop_highest: v?.drop_highest ?? 0,
      never_drop: v?.never_drop ?? [],
    })),
  assignments: z
    .array(CanvasAssignmentSchema)
    .optional()
    .transform((v) => v ?? []),
});

export type CanvasCourse = z.infer<typeof CanvasCourseSchema>;
export type CanvasAssignment = z.infer<typeof CanvasAssignmentSchema>;
export type CanvasAssignmentGroup = z.infer<typeof CanvasAssignmentGroupSchema>;
export type CanvasSubmission = z.infer<typeof CanvasSubmissionSchema>;

/** One course's grading data, as the sync needs it. */
export interface CanvasCourseData {
  course: CanvasCourse;
  groups: CanvasAssignmentGroup[];
}

/** The student's own enrollment score for a course, if Canvas shows it. */
export function studentCurrentScore(course: CanvasCourse): number | null {
  const e = course.enrollments.find((x) => x.type === "student" || x.type === "StudentEnrollment");
  return e?.computed_current_score ?? null;
}
