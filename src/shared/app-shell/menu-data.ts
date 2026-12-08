import "server-only";
import { asc, eq } from "drizzle-orm";
import { cache } from "react";
import { connection } from "next/server";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { courseLabel } from "@/shared/lib/course-name";
import { semesterChoice } from "@/shared/semester/choice";
import { getSemesterOptions, semesterCookie } from "@/shared/semester/server";
import type { MenuCourse } from "./menu";

/**
 * The courses listed under "Courses" in the menu: those of the semester picked in the top bar (the cookie), else the
 * default semester. A light query (no assignments), cached per request so the sidebar and the breadcrumb share it.
 * Reads the session and the cookie, so render the callers inside <Suspense>.
 */
export const getMenuCourses = cache(async (): Promise<MenuCourse[]> => {
  await connection();
  const student = await getCurrentStudent();
  const [{ semesters, defaultId }, cookie] = await Promise.all([getSemesterOptions(), semesterCookie()]);
  const choice = semesterChoice({}, cookie);
  // Like the pages: a saved id that isn't one of this student's semesters falls back to the default.
  const picked = choice.semesterId && semesters.some((s) => s.id === choice.semesterId) ? choice.semesterId : null;
  const semesterId = choice.all ? null : (picked ?? defaultId);
  const rows = db
    .select({
      id: courses.id,
      code: courses.code,
      displayName: courses.displayName,
      color: courses.color,
      semesterId: courses.semesterId,
    })
    .from(courses)
    .where(eq(courses.studentId, student.id))
    .orderBy(asc(courses.code))
    .all();
  return rows
    .filter((r) => !semesterId || r.semesterId === semesterId)
    .map((r) => ({ id: r.id, code: courseLabel(r), color: r.color }));
});
