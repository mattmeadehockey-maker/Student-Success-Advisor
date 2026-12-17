/**
 * Putting an existing individual student into an institution, or taking them out. Used by the owner when moving students
 * who signed up on their own into the organization version. Seats are enforced here, like at sign-up. No Next
 * imports, so tests use an in-memory database.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { capacityOf } from "./capacity";
import { listInstitutions } from "./institutions";

export type MoveResult = { ok: true; institutionName: string } | { ok: false; message: string };

export function moveStudentToInstitution(db: Db, studentId: string, institutionId: string): MoveResult {
  const student = db
    .select({ id: students.id, institutionId: students.institutionId })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  if (!student) return { ok: false, message: "That student no longer exists." };
  const institution = listInstitutions(db).find((s) => s.id === institutionId);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  if (institution.status !== "pilot" && institution.status !== "licensed") return { ok: false, message: `${institution.name}'s license has ended.` };
  if (student.institutionId === institution.id) return { ok: false, message: `Already in ${institution.name}.` };
  if (student.institutionId) return { ok: false, message: "Remove them from their current institution first." };
  if (capacityOf(db, institution.id).full) return { ok: false, message: `${institution.name} has no seats left.` };
  db.update(students).set({ institutionId: institution.id }).where(eq(students.id, studentId)).run();
  return { ok: true, institutionName: institution.name };
}

/** Back to an individual. Returns the institution they left, or null if they were not in one. */
export function removeStudentFromInstitution(db: Db, studentId: string): string | null {
  const row = db
    .select({ institutionId: students.institutionId })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  if (!row?.institutionId) return null;
  const name = listInstitutions(db).find((s) => s.id === row.institutionId)?.name ?? "their institution";
  db.update(students).set({ institutionId: null }).where(eq(students.id, studentId)).run();
  return name;
}
