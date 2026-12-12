/**
 * Which of a student's courses have at least one score yet. Drives the "Your current grades" setup step (which course
 * is next), the Advisor home card and the Files page card. Pure over the database, one student at a time.
 */

import { and, eq, isNotNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { assignments, courses } from "@/shared/db/schema";

/** The ids of the student's courses that have a saved score on any assignment. */
export function coursesWithScores(db: Db, studentId: string): Set<string> {
  const rows = db
    .selectDistinct({ id: courses.id })
    .from(courses)
    .innerJoin(assignments, eq(assignments.courseId, courses.id))
    .where(and(eq(courses.studentId, studentId), isNotNull(assignments.score)))
    .all();
  return new Set(rows.map((r) => r.id));
}

/**
 * The course to send a student with no scores to: the first one in their list. Null when they have no courses or
 * already have a score somewhere (nothing to ask for).
 */
export function firstCourseWithoutScores(db: Db, studentId: string): { id: string; code: string } | null {
  const own = db
    .select({ id: courses.id, code: courses.code })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .orderBy(courses.createdAt)
    .all();
  if (own.length === 0) return null;
  return coursesWithScores(db, studentId).size === 0 ? own[0] : null;
}
