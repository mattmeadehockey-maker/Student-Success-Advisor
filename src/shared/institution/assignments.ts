/**
 * Who advises whom, and an advisor's private notes (restructure plan 5.4, 5.5, 7.6). No Next imports, so tests use an
 * in-memory database. The database itself refuses an advisor from another institution (rules R5 and R6).
 */

import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  accounts,
  advisorAssignmentHistory,
  advisorAssignments,
  advisorNotes,
  institutionStaff,
  students,
} from "@/shared/db/schema";

export type AssignResult = { ok: true } | { ok: false; message: string };

/** Assigns (or moves) a student to an advisor of the same institution. The old assignment is kept in history. */
export function assignStudent(
  db: Db,
  input: {
    studentId: string;
    advisorAccountId: string;
    institutionId: string;
    term?: string | null;
    by?: string | null;
  },
  now: Date = new Date(),
): AssignResult {
  const student = db
    .select({ institutionId: students.institutionId })
    .from(students)
    .where(eq(students.id, input.studentId))
    .get();
  if (!student || student.institutionId !== input.institutionId)
    return { ok: false, message: "That student isn't in your institution." };
  const advisor = db
    .select({ id: institutionStaff.accountId })
    .from(institutionStaff)
    .where(
      and(
        eq(institutionStaff.accountId, input.advisorAccountId),
        eq(institutionStaff.institutionId, input.institutionId),
        eq(institutionStaff.status, "active"),
        eq(institutionStaff.advises, true),
      ),
    )
    .get();
  if (!advisor) return { ok: false, message: "That person isn't an active advisor at your institution." };
  return db.transaction((tx) => {
    const t = tx as unknown as Db;
    const old = t.select().from(advisorAssignments).where(eq(advisorAssignments.studentId, input.studentId)).get();
    if (old?.advisorAccountId === input.advisorAccountId) return { ok: true } as const;
    if (old)
      t.insert(advisorAssignmentHistory)
        .values({ ...old, endedAt: now, endedReason: "reassigned" })
        .run();
    const values = {
      advisorAccountId: input.advisorAccountId,
      institutionId: input.institutionId,
      term: input.term ?? old?.term ?? null,
      source: "manual" as const,
      assignedByAccountId: input.by ?? null,
      assignedAt: now,
    };
    t.insert(advisorAssignments)
      .values({ studentId: input.studentId, ...values })
      .onConflictDoUpdate({ target: advisorAssignments.studentId, set: values })
      .run();
    return { ok: true } as const;
  });
}

export function unassignStudent(db: Db, studentId: string, now: Date = new Date()): void {
  db.transaction((tx) => {
    const t = tx as unknown as Db;
    const old = t.select().from(advisorAssignments).where(eq(advisorAssignments.studentId, studentId)).get();
    if (!old) return;
    t.insert(advisorAssignmentHistory)
      .values({ ...old, endedAt: now, endedReason: "reassigned" })
      .run();
    t.delete(advisorAssignments).where(eq(advisorAssignments.studentId, studentId)).run();
  });
}

/** The student ids an advisor currently advises. */
export const assignedStudentIds = (db: Db, advisorAccountId: string): string[] =>
  db
    .select({ id: advisorAssignments.studentId })
    .from(advisorAssignments)
    .where(eq(advisorAssignments.advisorAccountId, advisorAccountId))
    .all()
    .map((r) => r.id);

/** Whether this advisor is the student's current advisor. The one check behind every advisor page about a student. */
export const advises = (db: Db, advisorAccountId: string, studentId: string): boolean =>
  !!db
    .select({ id: advisorAssignments.studentId })
    .from(advisorAssignments)
    .where(and(eq(advisorAssignments.studentId, studentId), eq(advisorAssignments.advisorAccountId, advisorAccountId)))
    .get();

export function assignmentMap(db: Db, institutionId: string): Map<string, string> {
  return new Map(
    db
      .select({ s: advisorAssignments.studentId, a: advisorAssignments.advisorAccountId })
      .from(advisorAssignments)
      .where(eq(advisorAssignments.institutionId, institutionId))
      .all()
      .map((r) => [r.s, r.a]),
  );
}

export interface NoteRow {
  id: string;
  body: string;
  author: string;
  createdAt: Date;
}

export const MAX_NOTE = 5000;

export function addNote(
  db: Db,
  input: { studentId: string; authorAccountId: string; institutionId: string; body: string },
  now = new Date(),
): AssignResult {
  const body = input.body.replace(/\r/g, "").trim().slice(0, MAX_NOTE);
  if (!body) return { ok: false, message: "Write something first." };
  db.insert(advisorNotes)
    .values({
      studentId: input.studentId,
      authorAccountId: input.authorAccountId,
      institutionId: input.institutionId,
      body,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return { ok: true };
}

/** A student's notes, newest first, with each author's name. Callers check `advises` first. */
export function notesFor(db: Db, studentId: string): NoteRow[] {
  return db
    .select({
      id: advisorNotes.id,
      body: advisorNotes.body,
      author: accounts.username,
      createdAt: advisorNotes.createdAt,
    })
    .from(advisorNotes)
    .leftJoin(accounts, eq(accounts.id, advisorNotes.authorAccountId))
    .where(eq(advisorNotes.studentId, studentId))
    .orderBy(desc(advisorNotes.createdAt))
    .all()
    .map((r) => ({ ...r, author: r.author ?? "a former advisor" }));
}

/** A student's current advisor (name and title), or null. */
export function advisorOf(db: Db, studentId: string): { accountId: string; name: string; title: string | null } | null {
  const row = db
    .select({ accountId: advisorAssignments.advisorAccountId, name: accounts.username, title: institutionStaff.title })
    .from(advisorAssignments)
    .innerJoin(accounts, eq(accounts.id, advisorAssignments.advisorAccountId))
    .leftJoin(institutionStaff, eq(institutionStaff.accountId, advisorAssignments.advisorAccountId))
    .where(eq(advisorAssignments.studentId, studentId))
    .get();
  return row ?? null;
}
