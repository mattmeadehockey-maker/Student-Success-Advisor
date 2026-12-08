/**
 * Owns reading the student's saved grade scale (letters, cutoffs, GPA points) from the database, falling back to
 * the defaults. The GPA arithmetic itself is pure and lives in src/lib/gpa/.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import type { GradeScaleEntry } from "@/shared/grades";
import { DEFAULT_SCALE_ROWS, toLetterScale, type GradeScaleRow } from "../gpa";

/** The student's grade scale and GPA points: what they saved, or the standard defaults. */
export function studentScale(db: Db, studentId: string): GradeScaleRow[] {
  const saved = db.select({ s: students.gradeScale }).from(students).where(eq(students.id, studentId)).get()?.s;
  return saved && saved.length > 0 ? saved.map((r) => ({ ...r })) : DEFAULT_SCALE_ROWS.map((r) => ({ ...r }));
}

/** Saves the scale, or null to go back to the defaults. */
export function saveStudentScale(db: Db, studentId: string, rows: GradeScaleRow[] | null): void {
  db.update(students).set({ gradeScale: rows }).where(eq(students.id, studentId)).run();
}

/** Course rows with the student's own letter cutoffs attached, for courses that have none of their own. */
export function withDefaultScale<T extends object>(
  db: Db,
  studentId: string,
  rows: T[],
): (T & { defaultScale: GradeScaleEntry[] })[] {
  const defaultScale = toLetterScale(studentScale(db, studentId));
  return rows.map((r) => ({ ...r, defaultScale }));
}
