/**
 * Server-side data access for pages.
 *
 * better-sqlite3 is synchronous, so with Cache Components every read calls
 * `await connection()` first; otherwise the query would run once at build time
 * and its result would be baked into static HTML. Callers render these inside
 * <Suspense>.
 */

import "server-only";
import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/lib/db/client";
import { summarizeCourse, type CourseBundle, type CourseSummary } from "@/lib/db/mappers";
import { courses, students, type Student } from "@/lib/db/schema";

/**
 * V1 is single-user: the "current student" is the only one. This is the seam
 * where auth would plug in later.
 */
export async function getCurrentStudent(): Promise<Student | null> {
  await connection();
  return db.select().from(students).orderBy(asc(students.createdAt)).limit(1).get() ?? null;
}

export async function getCourseBundles(studentId: string): Promise<CourseBundle[]> {
  await connection();
  return db.query.courses.findMany({
    where: eq(courses.studentId, studentId),
    orderBy: asc(courses.code),
    with: { categories: true, scale: true, assignments: true, gradeRules: true },
  });
}

export async function getCourseSummaries(): Promise<{ student: Student | null; summaries: CourseSummary[] }> {
  const student = await getCurrentStudent();
  if (!student) return { student: null, summaries: [] };
  const bundles = await getCourseBundles(student.id);
  const now = new Date();
  return { student, summaries: bundles.map((b) => summarizeCourse(b, now)) };
}
