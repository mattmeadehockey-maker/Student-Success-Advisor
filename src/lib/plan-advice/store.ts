/**
 * Plan's saved data: snapshots (what Plan showed, kept so the page never calls Claude on every load) and
 * feedback (done / not useful / the task a recommendation became). Plain functions over a database handle,
 * so server actions and tests share them. Every function takes the student's id and touches only that
 * student's rows.
 */

import { and, desc, eq, gte, inArray } from "drizzle-orm";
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
