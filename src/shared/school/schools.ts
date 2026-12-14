/**
 * Customer schools, kept apart from individual students. A student belongs to at most one school (students.schoolId);
 * null means an individual using the app on their own. Anything an advisor of a school may see must come through
 * these functions, which always filter by school, so one school never reads another's students. No Next imports, so
 * tests use an in-memory database.
 */

import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { schools, students } from "@/shared/db/schema";

export type School = typeof schools.$inferSelect;

export function listSchools(db: Db): School[] {
  return db.select().from(schools).orderBy(asc(schools.name)).all();
}

export function createSchool(db: Db, name: string): School | null {
  const clean = name.trim().slice(0, 120);
  if (!clean) return null;
  return db.insert(schools).values({ name: clean }).onConflictDoNothing().returning().get() ?? null;
}

/** The school covering a student, or null for an individual (or a school whose license has ended). */
export function schoolOfStudent(db: Db, studentId: string): School | null {
  const row = db
    .select({ school: schools })
    .from(students)
    .innerJoin(schools, eq(students.schoolId, schools.id))
    .where(eq(students.id, studentId))
    .get();
  return row && row.school.status !== "ended" ? row.school : null;
}

/** Students covered by a school. The only sanctioned way to list a school's students. */
export function studentsInSchool(db: Db, schoolId: string): { id: string; name: string }[] {
  return db
    .select({ id: students.id, name: students.name })
    .from(students)
    .innerJoin(schools, eq(students.schoolId, schools.id))
    .where(and(eq(schools.id, schoolId), inArray(schools.status, ["pilot", "licensed"])))
    .all();
}

/** True when the student is covered by this school (an ended license covers no one). */
export function studentIsInSchool(db: Db, studentId: string, schoolId: string): boolean {
  return schoolOfStudent(db, studentId)?.id === schoolId;
}

/** Ends a school's reach: its students become individuals again and keep their own data. */
export function endSchoolLicense(db: Db, schoolId: string): void {
  db.update(students).set({ schoolId: null }).where(eq(students.schoolId, schoolId)).run();
  db.update(schools).set({ status: "ended", advisorViewEnabled: false }).where(eq(schools.id, schoolId)).run();
}

/** Students who are not covered by any school. */
export function individualStudentCount(db: Db): number {
  return db.select({ n: count() }).from(students).where(isNull(students.schoolId)).get()?.n ?? 0;
}
