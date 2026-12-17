/**
 * Customer institutions, kept apart from individual students. A student belongs to at most one institution (students.institutionId);
 * null means an individual using the app on their own. Anything an advisor of an institution may see must come through
 * these functions, which always filter by institution, so one institution never reads another's students. No Next imports, so
 * tests use an in-memory database.
 */

import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { institutions, students } from "@/shared/db/schema";

export type Institution = typeof institutions.$inferSelect;

export function listInstitutions(db: Db): Institution[] {
  return db.select().from(institutions).orderBy(asc(institutions.name)).all();
}

export function getInstitution(db: Db, id: string): Institution | null {
  return db.select().from(institutions).where(eq(institutions.id, id)).get() ?? null;
}

export function createInstitution(db: Db, name: string): Institution | null {
  const clean = name.trim().slice(0, 120);
  if (!clean) return null;
  return db.insert(institutions).values({ name: clean }).onConflictDoNothing().returning().get() ?? null;
}

/** The institution covering a student, or null for an individual (or an institution whose license has ended). */
export function institutionOfStudent(db: Db, studentId: string): Institution | null {
  const row = db
    .select({ school: institutions })
    .from(students)
    .innerJoin(institutions, eq(students.institutionId, institutions.id))
    .where(eq(students.id, studentId))
    .get();
  return row && row.school.status !== "ended" && row.school.status !== "closed" ? row.school : null;
}

/** Students covered by an institution. The only sanctioned way to list an institution's students. */
export function studentsInInstitution(db: Db, institutionId: string): { id: string; name: string }[] {
  return db
    .select({ id: students.id, name: students.name })
    .from(students)
    .innerJoin(institutions, eq(students.institutionId, institutions.id))
    .where(
      and(
        eq(institutions.id, institutionId),
        inArray(institutions.status, ["pilot", "licensed", "closing"]),
        eq(students.onLeave, false),
      ),
    )
    .all();
}

/** True when the student is covered by this institution (an ended license covers no one). */
export function studentIsInInstitution(db: Db, studentId: string, institutionId: string): boolean {
  return institutionOfStudent(db, studentId)?.id === institutionId;
}

/** Ends an institution's reach: its students become individuals again and keep their own data. */
export function endInstitutionLicense(db: Db, institutionId: string): void {
  db.update(students).set({ institutionId: null }).where(eq(students.institutionId, institutionId)).run();
  db.update(institutions)
    .set({ status: "ended", advisorViewEnabled: false })
    .where(eq(institutions.id, institutionId))
    .run();
}

/** Students who are not covered by any institution. */
export function individualStudentCount(db: Db): number {
  return db.select({ n: count() }).from(students).where(isNull(students.institutionId)).get()?.n ?? 0;
}
