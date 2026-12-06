/**
 * Owns the one bridge from the statistics to the GPA functions: a statistics course as `computeGpa` reads it, with
 * its letter today from the course's own scale.
 */

import { withFinalGrade, type GpaCourse } from "@/shared/gpa";
import { currentGrade, letterFor } from "@/shared/grades";
import type { StatsCourse } from "./types";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

/**
 * A course as the GPA function reads it: its letter today, from the course's own scale; or, once the course is
 * finished and on the transcript, its final grade and credits from there.
 */
export function toGpaCourse(course: StatsCourse): GpaCourse {
  return withFinalGrade(
    {
      id: course.id,
      code: course.code,
      targetGrade: course.targetGrade,
      gradedCredits: course.gradedCredits,
      letter: letterFor(currentGrade(course.input).percent, course.input.scale ?? [...DEFAULT_GRADE_SCALE]),
    },
    course.final,
  );
}

/**
 * The course as GPA counts it with the letter it had at some point in the semester (a week of the GPA-over-time
 * chart, a what-if). Credits and pass/fail come from the transcript's final grade when there is one; a final that
 * isn't a letter (pass/fail, withdrawal) keeps the course out whatever the letter.
 */
export function gpaCourseWithLetter(course: StatsCourse, letter: string | null): GpaCourse {
  const counted = toGpaCourse(course);
  if (course.final && course.final.gradeType !== "letter") return counted;
  return { ...counted, letter };
}
