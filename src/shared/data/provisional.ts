/**
 * Which courses show a grade built only from Canvas's own assignment groups: linked to Canvas, with categories that
 * all came from Canvas, and no confirmed syllabus yet. The grade is real but provisional: the syllabus stays the
 * source of truth, and the moment one is confirmed its categories replace Canvas's (see syllabusGoverned in the Canvas
 * sync). No Next imports, so tests run it on an in-memory database.
 */

import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses, gradingCategories, syllabusDocs } from "@/shared/db/schema";

export function provisionalCourseIds(db: Db, studentId: string): Set<string> {
  const ids = db
    .select({ id: courses.id, canvasCourseId: courses.canvasCourseId })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .all()
    .filter((c) => c.canvasCourseId)
    .map((c) => c.id);
  if (ids.length === 0) return new Set();
  const cats = db
    .select({ courseId: gradingCategories.courseId, canvasGroupId: gradingCategories.canvasGroupId })
    .from(gradingCategories)
    .where(inArray(gradingCategories.courseId, ids))
    .all();
  const withCategories = new Set(cats.map((c) => c.courseId));
  const hasOwn = new Set(cats.filter((c) => !c.canvasGroupId).map((c) => c.courseId));
  const confirmed = new Set(
    db
      .select({ courseId: syllabusDocs.courseId })
      .from(syllabusDocs)
      .where(and(eq(syllabusDocs.studentId, studentId), eq(syllabusDocs.status, "confirmed")))
      .all()
      .map((d) => d.courseId),
  );
  return new Set(ids.filter((id) => withCategories.has(id) && !hasOwn.has(id) && !confirmed.has(id)));
}

export const isProvisional = (db: Db, studentId: string, courseId: string): boolean =>
  provisionalCourseIds(db, studentId).has(courseId);
