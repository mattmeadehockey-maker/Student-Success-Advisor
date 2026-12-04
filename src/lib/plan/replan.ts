/**
 * Rebuilds the student's plan in the tasks table.
 *
 * Open items (upcoming, due from now until PLAN_HORIZON_DAYS out) get steps:
 * Claude's stored steps for big items when present, otherwise the template.
 * Steps already done are skipped. The schedule is then written as a diff:
 * unchanged tasks keep their row, moved ones are updated, stale ones (item
 * graded, removed or past due) deleted. Done tasks and tasks the engine
 * didn't make are never touched, and their minutes count toward the cap.
 *
 * Cheap and idempotent, so it runs whenever the Today screen loads.
 */

import { withCourseLabel } from "@/lib/course-name";
import { and, eq, inArray } from "drizzle-orm";
import { addDays, ymdInTz } from "@/lib/dates";
import type { Db } from "@/lib/db/connection";
import { courses, students, subtaskPlans, tasks, type Assignment } from "@/lib/db/schema";
import { withDefaultScale } from "@/lib/gpa-store";
import { courseContexts, priorityInputFor, type CourseContext } from "./context";
import { priorityScore } from "./priority";
import { schedule, type DayLoad, type ScheduleItem } from "./schedule";
import { effectiveHours, isBigItem, isPlannable, STEP_LIMITS, templateSteps, type PlanStep } from "./subtasks";

/** How far ahead items are planned. Long enough for a writing template's D-7 step. */
export const PLAN_HORIZON_DAYS = 21;

export interface OpenItem {
  assignment: Assignment;
  course: CourseContext;
  dueDay: string;
  shareOfFinal: number;
  priority: number;
  big: boolean;
  hours: number;
}

export interface PlanContext {
  timezone: string;
  today: string;
  capMinutes: number;
  items: OpenItem[];
}

export function loadPlanContext(db: Db, studentId: string, now: Date): PlanContext | null {
  const student = db.select().from(students).where(eq(students.id, studentId)).get();
  if (!student) return null;
  const tz = student.timezone;
  const today = ymdInTz(now, tz);
  const horizon = addDays(today, PLAN_HORIZON_DAYS);
  const bundles = withDefaultScale(
    db,
    studentId,
    db.query.courses
      .findMany({
        where: eq(courses.studentId, studentId),
        with: { categories: true, scale: true, assignments: true, gradeRules: true },
      })
      .sync()
      .map(withCourseLabel),
  );
  const ctx = courseContexts(bundles, now);

  const items: OpenItem[] = [];
  for (const b of bundles) {
    const c = ctx.get(b.id)!;
    for (const a of b.assignments) {
      if (a.status !== "upcoming" || !a.dueAt || a.dueAt < now || !isPlannable(a)) continue;
      const dueDay = ymdInTz(a.dueAt, tz);
      if (dueDay > horizon) continue;
      const p = priorityInputFor(c, a, null);
      const sized = { title: a.title, estimatedHours: a.estimatedHours, shareOfFinal: p.shareOfFinal };
      const hours = effectiveHours(sized);
      items.push({
        assignment: a,
        course: c,
        dueDay,
        shareOfFinal: p.shareOfFinal,
        priority: priorityScore({ ...p, estimatedHours: hours }, now, tz).score,
        big: isBigItem(sized),
        hours,
      });
    }
  }
  return { timezone: tz, today, capMinutes: Math.round(student.dailyHoursCap * 60), items };
}

export interface ReplanResult {
  inserted: number;
  updated: number;
  deleted: number;
  days: DayLoad[];
}

export function replan(db: Db, studentId: string, now: Date = new Date()): ReplanResult {
  const pc = loadPlanContext(db, studentId, now);
  if (!pc) return { inserted: 0, updated: 0, deleted: 0, days: [] };
  const { today, capMinutes, items } = pc;

  const courseIds = db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .all()
    .map((c) => c.id);
  const existing = courseIds.length ? db.select().from(tasks).where(inArray(tasks.courseId, courseIds)).all() : [];

  const doneByItem = new Map<string, { step: string; minutes: number }[]>();
  for (const t of existing) {
    if (!t.done || !t.planStep || !t.assignmentId) continue;
    doneByItem.set(t.assignmentId, [
      ...(doneByItem.get(t.assignmentId) ?? []),
      { step: t.planStep, minutes: t.estimatedMinutes },
    ]);
  }
  /** What's left of each step: done steps drop out; a split step keeps only its undone minutes. */
  const remaining = (assignmentId: string, steps: PlanStep[]): PlanStep[] => {
    const done = doneByItem.get(assignmentId) ?? [];
    return steps.flatMap((step) => {
      if (done.some((d) => d.step === step.key)) return [];
      const parts = done.filter((d) => d.step.startsWith(`${step.key}.`));
      if (parts.length === 0) return [step];
      const left = step.minutes - parts.reduce((m, d) => m + d.minutes, 0);
      if (left < STEP_LIMITS.minMinutes) return [];
      const partsDone = Math.max(...parts.map((d) => Number(d.step.slice(step.key.length + 1)) || 0));
      return [{ ...step, minutes: left, partsDone }];
    });
  };
  const fixedMinutes = new Map<string, number>();
  for (const t of existing) {
    if (t.scheduledFor >= today && (t.done || !t.planStep)) {
      fixedMinutes.set(t.scheduledFor, (fixedMinutes.get(t.scheduledFor) ?? 0) + t.estimatedMinutes);
    }
  }

  const itemIds = items.map((i) => i.assignment.id);
  const stored = new Map(
    (itemIds.length ? db.select().from(subtaskPlans).where(inArray(subtaskPlans.assignmentId, itemIds)).all() : []).map(
      (p) => [p.assignmentId, p.steps],
    ),
  );

  const scheduleItems: ScheduleItem[] = items.map((i) => {
    const sized = {
      title: i.assignment.title,
      estimatedHours: i.assignment.estimatedHours,
      shareOfFinal: i.shareOfFinal,
    };
    const steps: PlanStep[] = (i.big && stored.get(i.assignment.id)) || templateSteps(sized);
    return {
      assignmentId: i.assignment.id,
      courseId: i.course.ref.id,
      dueDay: i.dueDay,
      priority: i.priority,
      big: i.big,
      steps: remaining(i.assignment.id, steps),
    };
  });
  const result = schedule({ today, capMinutes, items: scheduleItems, fixedMinutes });

  // Diff against the engine's open tasks.
  const open = new Map<string, (typeof existing)[number]>();
  const duplicates: string[] = [];
  for (const t of existing) {
    if (t.done || !t.planStep || !t.assignmentId) continue;
    const key = `${t.assignmentId}:${t.planStep}`;
    if (open.has(key)) duplicates.push(t.id);
    else open.set(key, t);
  }

  let inserted = 0;
  let updated = 0;
  db.transaction((tx) => {
    for (const want of result.tasks) {
      const key = `${want.assignmentId}:${want.planStep}`;
      const have = open.get(key);
      open.delete(key);
      if (!have) {
        tx.insert(tasks)
          .values({
            courseId: want.courseId,
            assignmentId: want.assignmentId,
            planStep: want.planStep,
            title: want.title,
            scheduledFor: want.day,
            estimatedMinutes: want.minutes,
          })
          .run();
        inserted++;
      } else if (
        have.scheduledFor !== want.day ||
        have.estimatedMinutes !== want.minutes ||
        have.title !== want.title
      ) {
        tx.update(tasks)
          .set({ scheduledFor: want.day, estimatedMinutes: want.minutes, title: want.title })
          .where(eq(tasks.id, have.id))
          .run();
        updated++;
      }
    }
    const stale = [...[...open.values()].map((t) => t.id), ...duplicates];
    if (stale.length) tx.delete(tasks).where(inArray(tasks.id, stale)).run();
  });

  return { inserted, updated, deleted: open.size + duplicates.length, days: result.days };
}

/** Open big items that would benefit from Claude's sub-tasks: no stored steps, none started. */
export function itemsNeedingSuggestions(
  db: Db,
  studentId: string,
  now: Date,
  limit: number,
): { today: string; items: OpenItem[] } {
  const pc = loadPlanContext(db, studentId, now);
  if (!pc) return { today: "", items: [] };
  const big = pc.items.filter((i) => i.big);
  if (big.length === 0) return { today: pc.today, items: [] };
  const ids = big.map((i) => i.assignment.id);
  const haveSteps = new Set(
    db
      .select({ id: subtaskPlans.assignmentId })
      .from(subtaskPlans)
      .where(inArray(subtaskPlans.assignmentId, ids))
      .all()
      .map((r) => r.id),
  );
  const started = new Set(
    db
      .select({ id: tasks.assignmentId })
      .from(tasks)
      .where(and(inArray(tasks.assignmentId, ids), eq(tasks.done, true)))
      .all()
      .map((r) => r.id),
  );
  const items = big
    .filter((i) => !haveSteps.has(i.assignment.id) && !started.has(i.assignment.id))
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay))
    .slice(0, limit);
  return { today: pc.today, items };
}
