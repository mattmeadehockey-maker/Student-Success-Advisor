/**
 * Tasks an advisor gives a student (feature D, approved 2026-12-17): a short to-do the student sees and marks done, and
 * the advisor sees whether and when. A task is not graded and is not part of any academic record. No Next imports.
 */

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, advisorTasks, students } from "@/shared/db/schema";
import { assignedStudentIds, advises } from "./assignments";
import { recordActivity } from "./activity";

export const MAX_TASK = 200;
export type TaskResult = { ok: true } | { ok: false; message: string };

export interface TaskRow {
  id: string;
  studentId: string;
  title: string;
  dueOn: string | null;
  from: string;
  createdAt: Date;
  doneAt: Date | null;
}

const ymd = /^\d{4}-\d{2}-\d{2}$/;

/** An advisor gives one of their own students a task. */
export function addTask(
  db: Db,
  input: { studentId: string; advisorAccountId: string; institutionId: string; title: string; dueOn?: string | null },
  now: Date = new Date(),
): TaskResult {
  const title = input.title.replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, message: "Write the task first." };
  if (title.length > MAX_TASK) return { ok: false, message: `Keep it under ${MAX_TASK} characters.` };
  const due = input.dueOn?.trim() || null;
  if (due && (!ymd.test(due) || Number.isNaN(Date.parse(`${due}T00:00:00Z`)))) {
    return { ok: false, message: "That date isn't valid." };
  }
  if (!advises(db, input.advisorAccountId, input.studentId)) {
    return { ok: false, message: "You can only give tasks to your own students." };
  }
  db.insert(advisorTasks)
    .values({
      studentId: input.studentId,
      institutionId: input.institutionId,
      authorAccountId: input.advisorAccountId,
      title,
      dueOn: due,
      createdAt: now,
    })
    .run();
  recordActivity(
    db,
    {
      institutionId: input.institutionId,
      accountId: input.advisorAccountId,
      kind: "task",
      studentId: input.studentId,
      text: title,
    },
    now,
  );
  return { ok: true };
}

const select = (db: Db) =>
  db
    .select({
      id: advisorTasks.id,
      studentId: advisorTasks.studentId,
      title: advisorTasks.title,
      dueOn: advisorTasks.dueOn,
      from: accounts.username,
      createdAt: advisorTasks.createdAt,
      doneAt: advisorTasks.doneAt,
    })
    .from(advisorTasks)
    .leftJoin(accounts, eq(accounts.id, advisorTasks.authorAccountId));

const shape = (r: Omit<TaskRow, "from"> & { from: string | null }): TaskRow => ({
  ...r,
  from: r.from ?? "a former advisor",
});

/** A student's tasks: open ones first (soonest due first), then the ones they finished, newest first. */
export function tasksForStudent(db: Db, studentId: string): TaskRow[] {
  const rows = select(db)
    .where(and(eq(advisorTasks.studentId, studentId), isNull(advisorTasks.canceledAt)))
    .orderBy(desc(advisorTasks.createdAt))
    .all()
    .map(shape);
  const open = rows
    .filter((r) => !r.doneAt)
    .sort(
      (a, b) => (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999") || a.createdAt.getTime() - b.createdAt.getTime(),
    );
  const done = rows.filter((r) => r.doneAt).sort((a, b) => b.doneAt!.getTime() - a.doneAt!.getTime());
  return [...open, ...done.slice(0, 10)];
}

/** The student marks their own task done (or takes it back). */
export function setTaskDone(db: Db, studentId: string, taskId: string, done: boolean, now: Date = new Date()): boolean {
  const res = db
    .update(advisorTasks)
    .set({ doneAt: done ? now : null })
    .where(and(eq(advisorTasks.id, taskId), eq(advisorTasks.studentId, studentId), isNull(advisorTasks.canceledAt)))
    .run();
  return res.changes > 0;
}

/** The advisor withdraws a task they gave (it disappears for the student). Only the advisor who gives it, or the student's current advisor. */
export function cancelTask(db: Db, advisorAccountId: string, taskId: string, now: Date = new Date()): boolean {
  const t = db.select().from(advisorTasks).where(eq(advisorTasks.id, taskId)).get();
  if (!t || !advises(db, advisorAccountId, t.studentId)) return false;
  return db.update(advisorTasks).set({ canceledAt: now }).where(eq(advisorTasks.id, taskId)).run().changes > 0;
}

export interface AdvisorTaskRow extends TaskRow {
  student: string;
  overdue: boolean;
}

/** Tasks of an advisor's own students: open first (overdue on top), then recently done. For the student page and the queue. */
export function tasksForAdvisor(
  db: Db,
  advisorAccountId: string,
  opts: { studentId?: string; today?: string } = {},
): AdvisorTaskRow[] {
  const ids = opts.studentId
    ? assignedStudentIds(db, advisorAccountId).filter((s) => s === opts.studentId)
    : assignedStudentIds(db, advisorAccountId);
  if (ids.length === 0) return [];
  const names = new Map(
    db
      .select({ id: students.id, first: students.firstName, last: students.lastName })
      .from(students)
      .where(inArray(students.id, ids))
      .all()
      .map((s) => [s.id, [s.first, s.last].filter(Boolean).join(" ") || "A student"]),
  );
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  return select(db)
    .where(and(inArray(advisorTasks.studentId, ids), isNull(advisorTasks.canceledAt)))
    .orderBy(asc(advisorTasks.dueOn), desc(advisorTasks.createdAt))
    .all()
    .map(shape)
    .map((r) => ({
      ...r,
      student: names.get(r.studentId) ?? "A student",
      overdue: !r.doneAt && !!r.dueOn && r.dueOn < today,
    }))
    .sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || Number(b.overdue) - Number(a.overdue));
}
