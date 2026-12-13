/**
 * The stored degree plan (one row per student), always scoped by student, plus the edits a student makes to it. The
 * db is passed in so tests use an in-memory database. Edits are pure functions over the plan, saved by updatePlan.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { degreePlans } from "@/shared/db/schema";
import type { DegreePlan, PlannedCourse } from "./types";

/** At most this many AI drafts a day. */
export const MAX_PLAN_DRAFTS_PER_DAY = 5;
/** At most this many courses in one term. */
export const MAX_COURSES_PER_TERM = 10;

const day = (now: Date) => now.toISOString().slice(0, 10);

function row(db: Db, studentId: string) {
  return db.select().from(degreePlans).where(eq(degreePlans.studentId, studentId)).get();
}

export function getDegreePlan(db: Db, studentId: string): DegreePlan | null {
  return row(db, studentId)?.planJson ?? null;
}

export function planAllowance(
  db: Db,
  studentId: string,
  now = new Date(),
): { ok: true } | { ok: false; message: string } {
  const r = row(db, studentId);
  if (r && r.draftsDay === day(now) && r.draftsCount >= MAX_PLAN_DRAFTS_PER_DAY)
    return { ok: false, message: "That's a lot of plan drafts for one day. Edit this one, or try again tomorrow." };
  return { ok: true };
}

/** Saves a fresh AI draft, replacing any plan, and counts it toward today's drafts. */
export function saveDraftedPlan(db: Db, studentId: string, plan: DegreePlan, now = new Date()): void {
  const r = row(db, studentId);
  const today = day(now);
  const draftsCount = r && r.draftsDay === today ? r.draftsCount + 1 : 1;
  db.insert(degreePlans)
    .values({ studentId, planJson: plan, draftsDay: today, draftsCount })
    .onConflictDoUpdate({
      target: degreePlans.studentId,
      set: { planJson: plan, draftsDay: today, draftsCount, updatedAt: now },
    })
    .run();
}

/** Applies an edit to the student's plan. False when there is no plan or the edit changed nothing. */
export function updatePlan(db: Db, studentId: string, edit: (plan: DegreePlan) => DegreePlan | null): boolean {
  const plan = getDegreePlan(db, studentId);
  if (!plan) return false;
  const next = edit(plan);
  if (!next) return false;
  db.update(degreePlans)
    .set({ planJson: next, updatedAt: new Date() })
    .where(eq(degreePlans.studentId, studentId))
    .run();
  return true;
}

export function deleteDegreePlan(db: Db, studentId: string): boolean {
  return db.delete(degreePlans).where(eq(degreePlans.studentId, studentId)).run().changes > 0;
}

// --- Edits (pure) ---------------------------------------------------------------------------------------------------

export function removePlannedCourse(plan: DegreePlan, courseId: string): DegreePlan | null {
  if (!plan.terms.some((t) => t.courses.some((c) => c.id === courseId))) return null;
  return { ...plan, terms: plan.terms.map((t) => ({ ...t, courses: t.courses.filter((c) => c.id !== courseId) })) };
}

export function movePlannedCourse(plan: DegreePlan, courseId: string, toTerm: string): DegreePlan | null {
  const course = plan.terms.flatMap((t) => t.courses).find((c) => c.id === courseId);
  const target = plan.terms.find((t) => t.term === toTerm);
  if (!course || !target || target.courses.some((c) => c.id === courseId)) return null;
  if (target.courses.length >= MAX_COURSES_PER_TERM) return null;
  return {
    ...plan,
    terms: plan.terms.map((t) =>
      t.term === toTerm
        ? { ...t, courses: [...t.courses, course] }
        : { ...t, courses: t.courses.filter((c) => c.id !== courseId) },
    ),
  };
}

export function addPlannedCourse(
  plan: DegreePlan,
  term: string,
  course: Omit<PlannedCourse, "addedBy" | "why">,
): DegreePlan | null {
  const target = plan.terms.find((t) => t.term === term);
  if (!target || target.courses.length >= MAX_COURSES_PER_TERM) return null;
  const added: PlannedCourse = { ...course, why: null, addedBy: "student" };
  return {
    ...plan,
    terms: plan.terms.map((t) => (t.term === term ? { ...t, courses: [...t.courses, added] } : t)),
  };
}
