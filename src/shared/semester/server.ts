/**
 * Server side of the shared semester choice: reads the address, then the cookie (see ./choice.ts). Reading the
 * cookie makes the caller dynamic, so render it inside <Suspense>.
 */

import "server-only";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { listSemesters } from "@/shared/semesters/semesters";
import { ALL_SEMESTERS } from "@/shared/stats/scope";
import { SEMESTER_COOKIE, semesterChoice, type SemesterChoice } from "./choice";

type SearchParams = Record<string, string | string[] | undefined>;

/** The cookie's raw value (for the picker, which works out the choice in the browser too). */
export async function semesterCookie(): Promise<string | undefined> {
  return (await cookies()).get(SEMESTER_COOKIE)?.value;
}

export async function getSemesterChoice(searchParams: SearchParams): Promise<SemesterChoice> {
  return semesterChoice(searchParams, await semesterCookie());
}

/** The id the statistics loaders take: a semester id, "all", or undefined for the default semester. */
export function statsScopeId(choice: SemesterChoice): string | undefined {
  return choice.all ? ALL_SEMESTERS : choice.semesterId;
}

export interface SemesterOptions {
  /** Every semester, in the student's order. */
  semesters: { id: string; name: string }[];
  /** The one shown when nothing is chosen: the first with courses (the loaders' fallback), else the first. */
  defaultId: string | null;
}

/** The signed-in student's semesters for the picker, in their order, and the default one. */
export const getSemesterOptions = cache(async (): Promise<SemesterOptions> => {
  const student = await getCurrentStudent();
  const withCourses = new Set(
    db
      .select({ semesterId: courses.semesterId })
      .from(courses)
      .where(eq(courses.studentId, student.id))
      .all()
      .map((r) => r.semesterId),
  );
  const semesters = listSemesters(db, student.id).map((s) => ({ id: s.id, name: s.name }));
  const defaultId = (semesters.find((s) => withCourses.has(s.id)) ?? semesters[0])?.id ?? null;
  return { semesters, defaultId };
});
