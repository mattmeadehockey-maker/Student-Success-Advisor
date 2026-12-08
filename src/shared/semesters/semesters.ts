/**
 * Semesters: the named groups the Gradebook's Courses tab lists courses under. Plain functions over a database
 * handle (no server-only, no UI) so seed, Canvas linking, the syllabus import and tests share them.
 */

import { and, asc, eq, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type { RunResult } from "better-sqlite3";
import { SEMESTER_NAME_MAX } from "./limits";
import * as schema from "@/shared/db/schema";
import { semesters, type Semester } from "@/shared/db/schema";

/** A `Db`, or the transaction handle inside `db.transaction(...)`. */
export type Conn = BaseSQLiteDatabase<"sync", RunResult, typeof schema>;

export { SEMESTER_NAME_MAX };

/**
 * The semester a course belongs under when nobody chose one: its own term text ("Fall 2026") if it has
 * any, otherwise Fall / Spring / Summer plus the year of its start date. Must stay in step with the
 * backfill in drizzle/0006_semesters.sql.
 */
export function semesterLabel(term: string, termStartDate: string): string {
  const t = term.trim();
  if (t) return t;
  const month = Number(termStartDate.slice(5, 7));
  const season = month >= 8 ? "Fall" : month >= 1 && month <= 5 ? "Spring" : "Summer";
  return `${season} ${termStartDate.slice(0, 4)}`;
}

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/** Trimmed, non-empty, not too long, and not already used by another of the student's semesters. */
export function checkSemesterName(db: Conn, studentId: string, raw: string, exceptId?: string): NameCheck {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, message: "Give the semester a name." };
  if (name.length > SEMESTER_NAME_MAX) return { ok: false, message: `Use ${SEMESTER_NAME_MAX} characters or fewer.` };
  const clash = db
    .select({ id: semesters.id })
    .from(semesters)
    .where(and(eq(semesters.studentId, studentId), sql`lower(${semesters.name}) = ${name.toLowerCase()}`))
    .all()
    .some((s) => s.id !== exceptId);
  return clash ? { ok: false, message: "You already have a semester with that name." } : { ok: true, name };
}

export function listSemesters(db: Conn, studentId: string): Semester[] {
  return db
    .select()
    .from(semesters)
    .where(eq(semesters.studentId, studentId))
    .orderBy(asc(semesters.position), asc(semesters.createdAt))
    .all();
}

/** A new semester at the top of the list. The caller has checked the name. */
export function addSemester(db: Conn, studentId: string, name: string): string {
  db.update(semesters)
    .set({ position: sql`${semesters.position} + 1` })
    .where(eq(semesters.studentId, studentId))
    .run();
  return db.insert(semesters).values({ studentId, name, position: 0 }).returning({ id: semesters.id }).get().id;
}

/** The student's semester with this name (ignoring case), made if it doesn't exist yet. */
export function ensureSemester(db: Conn, studentId: string, name: string): string {
  const existing = db
    .select({ id: semesters.id })
    .from(semesters)
    .where(and(eq(semesters.studentId, studentId), sql`lower(${semesters.name}) = ${name.trim().toLowerCase()}`))
    .get();
  return existing?.id ?? addSemester(db, studentId, name.trim());
}

/** Renumbers positions to follow `orderedIds`. False if the ids aren't exactly the student's semesters. */
export function reorderSemesters(db: Conn, studentId: string, orderedIds: string[]): boolean {
  const own = listSemesters(db, studentId).map((s) => s.id);
  if (orderedIds.length !== own.length || new Set(orderedIds).size !== own.length) return false;
  if (!orderedIds.every((id) => own.includes(id))) return false;
  orderedIds.forEach((id, position) => {
    db.update(semesters)
      .set({ position })
      .where(and(eq(semesters.id, id), eq(semesters.studentId, studentId)))
      .run();
  });
  return true;
}
