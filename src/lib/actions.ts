"use server";

/**
 * Server actions. Each one checks that the record belongs to the current
 * student (single user today, but the check is where auth plugs in), validates
 * input with zod, writes, then refreshes the current route.
 */

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { scaleFor } from "@/lib/db/mappers";
import { ASSIGNMENT_STATUSES, assignments, courses, gradeScaleEntries, students, tasks } from "@/lib/db/schema";

export interface ActionResult {
  ok: boolean;
  message: string;
}

async function requireStudent() {
  const student = await getCurrentStudent();
  if (!student) throw new Error("No student found. Run `npm run db:fresh` (or `npm run db:seed` for demo data).");
  return student;
}

function ownsCourse(studentId: string, courseId: string): boolean {
  return !!db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
}

// ---------------------------------------------------------------------------

export async function setTaskDone(taskId: string, done: boolean): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = z.object({ taskId: z.string().min(1), done: z.boolean() }).safeParse({ taskId, done });
  if (!parsed.success) return { ok: false, message: "Invalid task update." };

  const task = db.select({ courseId: tasks.courseId }).from(tasks).where(eq(tasks.id, taskId)).get();
  if (!task || !ownsCourse(student.id, task.courseId)) return { ok: false, message: "Task not found." };

  db.update(tasks).set({ done }).where(eq(tasks.id, taskId)).run();
  refresh();
  return { ok: true, message: done ? "Done" : "Reopened" };
}

const gradeSchema = z.object({
  assignmentId: z.string().min(1),
  score: z.number().finite().min(0).max(10_000).nullable(),
  status: z.enum(ASSIGNMENT_STATUSES),
});

export async function updateAssignmentGrade(input: z.input<typeof gradeSchema>): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = gradeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid score." };
  const { assignmentId, score } = parsed.data;
  let { status } = parsed.data;

  const row = db.select().from(assignments).where(eq(assignments.id, assignmentId)).get();
  if (!row || !ownsCourse(student.id, row.courseId)) return { ok: false, message: "Assignment not found." };

  // A recorded score means it's graded, unless it's explicitly missing/excused.
  if (score !== null && (status === "upcoming" || status === "submitted")) status = "graded";
  if (score === null && status === "graded") status = row.dueAt && row.dueAt < new Date() ? "submitted" : "upcoming";

  const gradedAt = score === null ? null : row.score === score && row.gradedAt ? row.gradedAt : new Date();
  db.update(assignments).set({ score, status, gradedAt }).where(eq(assignments.id, assignmentId)).run();
  refresh();
  return { ok: true, message: "Saved" };
}

const courseSettingsSchema = z.object({
  courseId: z.string().min(1),
  targetGrade: z.string().min(1),
  termStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

export async function updateCourseSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = courseSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { courseId, targetGrade, termStartDate } = parsed.data;
  if (!ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const scale = scaleFor(db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).all());
  if (!scale.some((s) => s.letter === targetGrade))
    return { ok: false, message: "That letter isn't on this course's scale." };

  db.update(courses).set({ targetGrade, termStartDate }).where(eq(courses.id, courseId)).run();
  refresh();
  return { ok: true, message: "Saved" };
}

export async function updatePlanSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = z.coerce.number().min(0.5).max(16).safeParse(formData.get("dailyHoursCap"));
  if (!parsed.success) return { ok: false, message: "Enter between 0.5 and 16 hours." };
  db.update(students).set({ dailyHoursCap: parsed.data }).where(eq(students.id, student.id)).run();
  refresh();
  return { ok: true, message: "Saved" };
}
