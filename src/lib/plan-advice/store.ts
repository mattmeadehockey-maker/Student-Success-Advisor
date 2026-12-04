/**
 * Plan's saved data: snapshots (what Plan showed, kept so the page never calls Claude on every load) and
 * feedback (done / not useful / the task a recommendation became). Plain functions over a database handle,
 * so server actions and tests share them. Every function takes the student's id and touches only that
 * student's rows.
 */

import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  courses,
  planFeedback,
  planSnapshots,
  tasks,
  PLAN_FEEDBACK_STATUSES,
  type PlanFeedback,
  type PlanSnapshot,
} from "@/lib/db/schema";
import type { Conn } from "@/lib/semesters/semesters";
import { TASK_MINUTES_MAX, TASK_MINUTES_MIN, TASK_TITLE_MAX } from "./task-limits";

export type TimeFrame = PlanSnapshot["timeFrame"];
export type FeedbackStatus = (typeof PLAN_FEEDBACK_STATUSES)[number];

/** Snapshots kept per student and time frame; older ones are removed when a new one is saved. */
export const SNAPSHOTS_KEPT = 8;
/** A recommendation marked "Not useful" stays out of new plans for this long. */
export const NOT_USEFUL_DAYS = 21;

export interface SnapshotInput {
  timeFrame: TimeFrame;
  periodKey: string;
  inputHash: string;
  signals: unknown;
  candidates: unknown;
  recommendations: unknown;
  writer: PlanSnapshot["writer"];
  model: string | null;
}

export function saveSnapshot(db: Conn, studentId: string, input: SnapshotInput, now: Date = new Date()): string {
  const row = db
    .insert(planSnapshots)
    .values({ studentId, generatedAt: now, ...input })
    .returning({ id: planSnapshots.id })
    .get();
  // Keep only the newest few for this time frame.
  const all = db
    .select({ id: planSnapshots.id })
    .from(planSnapshots)
    .where(and(eq(planSnapshots.studentId, studentId), eq(planSnapshots.timeFrame, input.timeFrame)))
    .orderBy(desc(planSnapshots.generatedAt), desc(planSnapshots.id))
    .all();
  const stale = all.slice(SNAPSHOTS_KEPT).map((r) => r.id);
  if (stale.length > 0)
    db.delete(planSnapshots)
      .where(and(eq(planSnapshots.studentId, studentId), inArray(planSnapshots.id, stale)))
      .run();
  return row.id;
}

/** The newest snapshot for a time frame (and period, when given), or null. */
export function latestSnapshot(
  db: Conn,
  studentId: string,
  timeFrame: TimeFrame,
  periodKey?: string,
): PlanSnapshot | null {
  const where = [eq(planSnapshots.studentId, studentId), eq(planSnapshots.timeFrame, timeFrame)];
  if (periodKey !== undefined) where.push(eq(planSnapshots.periodKey, periodKey));
  return (
    db
      .select()
      .from(planSnapshots)
      .where(and(...where))
      .orderBy(desc(planSnapshots.generatedAt), desc(planSnapshots.id))
      .get() ?? null
  );
}

/** Marks a recommendation done or not useful (or changes its mind), optionally recording the task it became. */
export function setFeedback(
  db: Conn,
  studentId: string,
  recommendationKey: string,
  status: FeedbackStatus,
  taskId: string | null = null,
  now: Date = new Date(),
): { ok: true } | { ok: false; message: string } {
  if (!recommendationKey || recommendationKey.length > 200) return { ok: false, message: "Recommendation not found." };
  if (!(PLAN_FEEDBACK_STATUSES as readonly string[]).includes(status))
    return { ok: false, message: "Pick done or not useful." };
  if (taskId !== null && !ownTask(db, studentId, taskId)) return { ok: false, message: "Task not found." };
  const existing = db
    .select()
    .from(planFeedback)
    .where(and(eq(planFeedback.studentId, studentId), eq(planFeedback.recommendationKey, recommendationKey)))
    .get();
  if (existing) {
    db.update(planFeedback)
      .set({ status, taskId: taskId ?? existing.taskId, updatedAt: now })
      .where(eq(planFeedback.id, existing.id))
      .run();
  } else {
    db.insert(planFeedback)
      .values({ studentId, recommendationKey, status, taskId, createdAt: now, updatedAt: now })
      .run();
  }
  return { ok: true };
}

/** Forgets a "done" or "not useful" mark. */
export function clearFeedback(db: Conn, studentId: string, recommendationKey: string): boolean {
  return (
    db
      .delete(planFeedback)
      .where(and(eq(planFeedback.studentId, studentId), eq(planFeedback.recommendationKey, recommendationKey)))
      .returning({ id: planFeedback.id })
      .all().length > 0
  );
}

export function listFeedback(db: Conn, studentId: string): PlanFeedback[] {
  return db.select().from(planFeedback).where(eq(planFeedback.studentId, studentId)).all();
}

/** Keys marked "Not useful" in the last NOT_USEFUL_DAYS, which new plans leave out. */
export function recentNotUsefulKeys(db: Conn, studentId: string, now: Date = new Date()): Set<string> {
  const since = new Date(now.getTime() - NOT_USEFUL_DAYS * 86_400_000);
  return new Set(
    db
      .select({ key: planFeedback.recommendationKey })
      .from(planFeedback)
      .where(
        and(
          eq(planFeedback.studentId, studentId),
          eq(planFeedback.status, "not-useful"),
          gte(planFeedback.updatedAt, since),
        ),
      )
      .all()
      .map((r) => r.key),
  );
}

/** True when the task is on one of this student's courses. */
function ownTask(db: Conn, studentId: string, taskId: string): boolean {
  const row = db
    .select({ id: tasks.id })
    .from(tasks)
    .innerJoin(courses, eq(courses.id, tasks.courseId))
    .where(and(eq(tasks.id, taskId), eq(courses.studentId, studentId)))
    .get();
  return !!row;
}

// ---------------------------------------------------------------------------
// Add to my tasks

export interface NewTaskInput {
  title: string;
  courseId: string;
  /** "YYYY-MM-DD" in the student's time zone. */
  date: string;
  minutes: number;
}

const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the task a name.")
    .max(TASK_TITLE_MAX, `Keep the name under ${TASK_TITLE_MAX} characters.`),
  courseId: z.string().min(1, "Pick a course.").max(64),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day."),
  minutes: z
    .number()
    .int("Use whole minutes.")
    .min(TASK_MINUTES_MIN, `At least ${TASK_MINUTES_MIN} minutes.`)
    .max(TASK_MINUTES_MAX, `At most ${TASK_MINUTES_MAX} minutes.`),
});

/** A real calendar day, not earlier than `today` ("YYYY-MM-DD"). */
function realDay(ymd: string): boolean {
  const d = new Date(`${ymd}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === ymd;
}

export function checkNewTask(
  raw: unknown,
  today: string,
): { ok: true; value: NewTaskInput } | { ok: false; message: string } {
  const parsed = taskSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the task and try again." };
  if (!realDay(parsed.data.date)) return { ok: false, message: "Pick a day." };
  if (parsed.data.date < today) return { ok: false, message: "Pick today or a later day." };
  return { ok: true, value: parsed.data };
}

/**
 * Creates a task from a recommendation, after the student confirmed it, and marks the recommendation as acted on.
 * The task is an ordinary one (no plan step), so the daily plan never moves or deletes it.
 */
export function addRecommendationToTasks(
  db: Conn,
  studentId: string,
  recommendationKey: string,
  raw: unknown,
  today: string,
  now: Date = new Date(),
): { ok: true; taskId: string } | { ok: false; message: string } {
  const check = checkNewTask(raw, today);
  if (!check.ok) return check;
  const { title, courseId, date, minutes } = check.value;
  const course = db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
  if (!course) return { ok: false, message: "Course not found." };
  if (!recommendationKey || recommendationKey.length > 200) return { ok: false, message: "Recommendation not found." };
  const task = db
    .insert(tasks)
    .values({ courseId, title, scheduledFor: date, estimatedMinutes: minutes })
    .returning({ id: tasks.id })
    .get();
  const marked = setFeedback(db, studentId, recommendationKey, "done", task.id, now);
  if (!marked.ok) throw new Error(marked.message); // rolls the transaction back
  return { ok: true, taskId: task.id };
}

export interface FeedbackState {
  status: FeedbackStatus;
  taskId: string | null;
  /** Whether the task it became is finished; null when there is no task. */
  taskDone: boolean | null;
}

/** Every mark the student made, by recommendation key, with whether the task it became is done. */
export function feedbackStates(db: Conn, studentId: string): Map<string, FeedbackState> {
  const rows = db
    .select({
      key: planFeedback.recommendationKey,
      status: planFeedback.status,
      taskId: planFeedback.taskId,
      taskDone: tasks.done,
    })
    .from(planFeedback)
    .leftJoin(tasks, eq(tasks.id, planFeedback.taskId))
    .where(eq(planFeedback.studentId, studentId))
    .all();
  return new Map(
    rows.map((r) => [r.key, { status: r.status, taskId: r.taskId, taskDone: r.taskId ? (r.taskDone ?? null) : null }]),
  );
}
