/**
 * "Quiz 4 posted: 88%. COMM 1000 moved from 91.2% to 91.6% (A-)." A sync that brings in new scores leaves one saved
 * notification per course saying what they did to the grade. Pure apart from `courseSnapshot`, which reads one course
 * from the database; no `server-only`, so tests run it on an in-memory database.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses } from "@/shared/db/schema";
import { toGradeInput } from "@/shared/db/mappers";
import { withDefaultScale } from "@/shared/data/gpa-store";
import { withCourseLabel } from "@/shared/lib/course-name";
import { currentGrade } from "@/shared/grades";
import type { DueNotification } from "./due";

export interface CourseSnapshot {
  courseId: string;
  code: string;
  percent: number | null;
  letter: string | null;
  /** How many items the course had at all (0 on the first import, when everything would look new). */
  itemCount: number;
  /** Items with a score, by id. `percent` is the score out of the points possible, when both are known. */
  scored: Map<string, { title: string; percent: number | null }>;
}

/** One course as it stands now, or null when it isn't there. */
export function courseSnapshot(db: Db, courseId: string): CourseSnapshot | null {
  const row = db.query.courses
    .findFirst({
      where: eq(courses.id, courseId),
      with: { categories: true, scale: true, assignments: true, gradeRules: true },
    })
    .sync();
  if (!row) return null;
  const [bundle] = withDefaultScale(db, row.studentId, [withCourseLabel(row)]);
  const grade = currentGrade(toGradeInput(bundle));
  const scored = new Map<string, { title: string; percent: number | null }>();
  for (const a of bundle.assignments) {
    if (a.score === null || a.status === "excused") continue;
    scored.set(a.id, {
      title: a.title,
      percent: a.pointsPossible && a.pointsPossible > 0 ? (a.score / a.pointsPossible) * 100 : null,
    });
  }
  return {
    courseId,
    code: bundle.code,
    percent: grade.percent,
    letter: grade.letter,
    itemCount: bundle.assignments.length,
    scored,
  };
}

const pct = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)}%`;
const whole = (n: number) => `${Math.round(n)}%`;

/** The notification for the scores a sync added to a course, or null when it added none (or this is the first import). */
export function scorePostedNotification(
  before: CourseSnapshot | null,
  after: CourseSnapshot | null,
  at: Date,
): DueNotification | null {
  if (!before || !after || before.itemCount === 0) return null;
  const fresh = [...after.scored].filter(([id]) => !before.scored.has(id)).map(([, v]) => v);
  if (fresh.length === 0) return null;

  const posted =
    fresh.length === 1
      ? `${fresh[0].title} posted${fresh[0].percent === null ? "" : `: ${whole(fresh[0].percent)}`}.`
      : `${fresh.length} scores posted.`;
  const letter = after.letter ? ` (${after.letter})` : "";
  let moved: string;
  if (after.percent === null) moved = "";
  else if (before.percent === null) moved = ` ${after.code} now stands at ${pct(after.percent)}${letter}.`;
  else if (pct(before.percent) === pct(after.percent))
    moved = ` ${after.code} stayed at ${pct(after.percent)}${letter}.`;
  else moved = ` ${after.code} moved from ${pct(before.percent)} to ${pct(after.percent)}${letter}.`;

  return {
    key: `score:${after.courseId}:${at.getTime()}`,
    kind: "grade",
    title: `${posted}${moved}`.trim(),
    body: null,
    href: `/courses/${after.courseId}`,
  };
}
