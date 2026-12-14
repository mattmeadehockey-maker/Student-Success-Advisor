/**
 * Putting an existing individual student into a school, or taking them out. Used by the owner when moving students
 * who signed up on their own into the organization version. Seats are enforced here, like at sign-up. No Next
 * imports, so tests use an in-memory database.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { capacityOf } from "./capacity";
import { listSchools } from "./schools";

export type MoveResult = { ok: true; schoolName: string } | { ok: false; message: string };

export function moveStudentToSchool(db: Db, studentId: string, schoolId: string): MoveResult {
  const student = db
    .select({ id: students.id, schoolId: students.schoolId })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  if (!student) return { ok: false, message: "That student no longer exists." };
  const school = listSchools(db).find((s) => s.id === schoolId);
  if (!school) return { ok: false, message: "That school no longer exists." };
  if (school.status === "ended") return { ok: false, message: `${school.name}'s license has ended.` };
  if (student.schoolId === school.id) return { ok: false, message: `Already in ${school.name}.` };
  if (student.schoolId) return { ok: false, message: "Remove them from their current school first." };
  if (capacityOf(db, school.id).full) return { ok: false, message: `${school.name} has no seats left.` };
  db.update(students).set({ schoolId: school.id }).where(eq(students.id, studentId)).run();
  return { ok: true, schoolName: school.name };
}

/** Back to an individual. Returns the school they left, or null if they were not in one. */
export function removeStudentFromSchool(db: Db, studentId: string): string | null {
  const row = db.select({ schoolId: students.schoolId }).from(students).where(eq(students.id, studentId)).get();
  if (!row?.schoolId) return null;
  const name = listSchools(db).find((s) => s.id === row.schoolId)?.name ?? "their school";
  db.update(students).set({ schoolId: null }).where(eq(students.id, studentId)).run();
  return name;
}
