/**
 * Owns the one bridge from the statistics to the GPA functions: a statistics course as `computeGpa` reads it, with
 * its letter today from the course's own scale.
 */

import type { GpaCourse } from "@/shared/gpa";
import { currentGrade, letterFor } from "@/shared/grades";
import type { StatsCourse } from "./types";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

/** A course as the GPA function reads it: its letter today, from the course's own scale. */
export function toGpaCourse(course: StatsCourse): GpaCourse {
  return {
    id: course.id,
    code: course.code,
    targetGrade: course.targetGrade,
    gradedCredits: course.gradedCredits,
    letter: letterFor(currentGrade(course.input).percent, course.input.scale ?? [...DEFAULT_GRADE_SCALE]),
  };
}
