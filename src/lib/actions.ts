"use server";

/**
 * Server actions. Each one checks that the record belongs to the current
 * student (single user today, but the check is where auth plugs in), validates
 * input with zod, writes, then refreshes the current route.
 */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { scaleFor } from "@/lib/db/mappers";
import { isPassTarget, isValidTarget, type GradeScaleEntry } from "@/lib/grades";
import {
  ASSIGNMENT_STATUSES,
  assignments,
  courses,
  gradeScaleEntries,
  gradingCategories,
  students,
  tasks,
} from "@/lib/db/schema";

export interface ActionResult {
  ok: boolean;
  message: string;
}

/**
 * Refresh the page being viewed and drop every page the client kept (the course page you opened
 * before changing a target, Today, the course list), so no screen keeps showing the old value.
 */
function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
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
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

const courseSettingsSchema = z.object({
  courseId: z.string().min(1),
  targetGrade: z.string().min(1),
  termStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

/** A cutoff typed by hand: blank means "not set", anything else must be a percent. */
function parsePercent(raw: FormDataEntryValue | null): number | null | "invalid" {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : "invalid";
}

export async function updateCourseSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = courseSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { courseId, targetGrade, termStartDate } = parsed.data;
  if (!ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const storedRows = db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).all();
  let scale = scaleFor(storedRows);

  // Hand-entered cutoffs ("cutoff:A" = 93.5). They replace the scale only when something changed.
  const typed = [...formData.entries()].filter(([k]) => k.startsWith("cutoff:"));
  let newScale: GradeScaleEntry[] | null = null;
  if (typed.length > 0) {
    const letters = typed.map(([k]) => k.slice("cutoff:".length));
    if (letters.length !== scale.length || !scale.every((e) => letters.includes(e.letter)))
      return { ok: false, message: "The grade scale changed since this page loaded. Refresh and try again." };
    const entries: GradeScaleEntry[] = [];
    for (const [k, raw] of typed) {
      const minPercent = parsePercent(raw);
      if (minPercent === null || minPercent === "invalid")
        return { ok: false, message: `${k.slice("cutoff:".length)} needs a cutoff between 0 and 100.` };
      entries.push({ letter: k.slice("cutoff:".length), minPercent });
    }
    // Keep the course's letter order (highest first); each cutoff must sit below the one above it.
    const order = scale.map((e) => e.letter);
    entries.sort((a, b) => order.indexOf(a.letter) - order.indexOf(b.letter));
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].minPercent >= entries[i - 1].minPercent)
        return { ok: false, message: `${entries[i].letter} must be below ${entries[i - 1].letter}.` };
    }
    if (entries.some((e, i) => e.minPercent !== scale[i].minPercent)) newScale = entries;
    scale = newScale ?? scale;
  }

  if (!isValidTarget(targetGrade, scale)) return { ok: false, message: "That letter isn't on this course's scale." };

  const passingPercent = parsePercent(formData.get("passingPercent"));
  if (passingPercent === "invalid") return { ok: false, message: "Passing grade needs a percent from 0 to 100." };

  db.transaction((tx) => {
    if (newScale) {
      tx.delete(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).run();
      tx.insert(gradeScaleEntries)
        .values(newScale.map((e) => ({ courseId, letter: e.letter, minPercent: e.minPercent })))
        .run();
    }
    tx.update(courses)
      .set({ targetGrade, termStartDate, passingPercent: isPassTarget(targetGrade) ? passingPercent : null })
      .where(eq(courses.id, courseId))
      .run();
  });
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/**
 * Grading breakdown typed in by hand, for a course with no syllabus (or one the syllabus didn't cover):
 * the grading mode, each category's weight and drop-lowest count, and optionally one new category.
 * Saving it makes the breakdown the student's: Canvas sync stops changing categories on this course.
 */
export async function updateGradeBreakdown(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const mode = formData.get("gradingMode");
  if (mode !== "weighted" && mode !== "points") return { ok: false, message: "Pick weighted or total points." };

  const existing = db.select().from(gradingCategories).where(eq(gradingCategories.courseId, courseId)).all();
  const edits: { id: string; weight: number; dropLowest: number }[] = [];
  for (const c of existing) {
    const weight = parsePercent(formData.get(`weight:${c.id}`));
    const drop = Number(String(formData.get(`drop:${c.id}`) ?? "0").trim() || "0");
    if (weight === "invalid") return { ok: false, message: `${c.name}: weight must be 0 to 100.` };
    if (!Number.isInteger(drop) || drop < 0 || drop > 50)
      return { ok: false, message: `${c.name}: drop-lowest must be a whole number from 0 to 50.` };
    // Weights are greyed out (and not sent) in points mode; keep what was there.
    edits.push({ id: c.id, weight: mode === "points" ? c.weight : (weight ?? 0), dropLowest: drop });
  }

  const newName = String(formData.get("newName") ?? "").trim();
  const newWeight = parsePercent(formData.get("newWeight"));
  const newDrop = Number(String(formData.get("newDrop") ?? "0").trim() || "0");
  if (newName) {
    if (newWeight === "invalid") return { ok: false, message: "New category: weight must be 0 to 100." };
    if (!Number.isInteger(newDrop) || newDrop < 0 || newDrop > 50)
      return { ok: false, message: "New category: drop-lowest must be a whole number from 0 to 50." };
    if (existing.some((c) => c.name.trim().toLowerCase() === newName.toLowerCase()))
      return { ok: false, message: `There's already a category called ${newName}.` };
  }

  db.transaction((tx) => {
    tx.update(courses).set({ gradingMode: mode }).where(eq(courses.id, courseId)).run();
    for (const e of edits)
      tx.update(gradingCategories)
        .set({ weight: e.weight, dropLowest: e.dropLowest })
        .where(and(eq(gradingCategories.id, e.id), eq(gradingCategories.courseId, courseId)))
        .run();
    if (newName)
      tx.insert(gradingCategories)
        .values({
          courseId,
          name: newName,
          weight: newWeight === "invalid" ? 0 : (newWeight ?? 0),
          dropLowest: newDrop,
          position: existing.reduce((m, c) => Math.max(m, c.position + 1), 0),
        })
        .run();
  });
  refreshEverywhere();

  const total = edits.reduce((s, e) => s + e.weight, 0) + (newName && typeof newWeight === "number" ? newWeight : 0);
  return {
    ok: true,
    message:
      mode === "weighted" && Math.abs(total - 100) > 0.05 ? `Saved. Weights total ${total}%, not 100%.` : "Saved",
  };
}

export async function updatePlanSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = z.coerce.number().min(0.5).max(16).safeParse(formData.get("dailyHoursCap"));
  if (!parsed.success) return { ok: false, message: "Enter between 0.5 and 16 hours." };
  db.update(students).set({ dailyHoursCap: parsed.data }).where(eq(students.id, student.id)).run();
  refresh();
  return { ok: true, message: "Saved" };
}
