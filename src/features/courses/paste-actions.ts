"use server";

/**
 * Paste your grades: the student copies their course site's Grades page and pastes it here. `previewPastedGrades`
 * says what saving would do and changes nothing. `applyPastedGrades` reads the paste again and applies only the rows
 * the student ticked (by key), so the browser never sends scores or points back to be trusted.
 */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { db } from "@/shared/db/client";
import { getCurrentStudent } from "@/shared/data/courses";
import { assignments, courses, gradingCategories } from "@/shared/db/schema";
import { MAX_PASTE_CHARS, parseGradesPaste, planPaste, type PlanItem } from "./lib/paste-grades";

export interface PastePreview {
  ok: boolean;
  message: string;
  items: PlanItem[];
  skipped: number;
}

export interface PasteApplied {
  ok: boolean;
  message: string;
}

function planFor(studentId: string, courseId: string, text: string) {
  const owns = db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
  if (!owns) return null;
  const parsed = parseGradesPaste(text);
  const local = db
    .select({
      id: assignments.id,
      title: assignments.title,
      pointsPossible: assignments.pointsPossible,
      score: assignments.score,
    })
    .from(assignments)
    .where(eq(assignments.courseId, courseId))
    .all();
  const categories = db
    .select({ id: gradingCategories.id, name: gradingCategories.name })
    .from(gradingCategories)
    .where(eq(gradingCategories.courseId, courseId))
    .all();
  return { parsed, items: planPaste(parsed.rows, local, categories) };
}

function checkInput(courseId: unknown, text: unknown): string | null {
  if (typeof courseId !== "string" || !courseId) return "Course not found.";
  if (typeof text !== "string" || !text.trim()) return "Paste your grades first.";
  if (text.length > MAX_PASTE_CHARS) return "That paste is too long. Copy just the Grades table.";
  return null;
}

export async function previewPastedGrades(courseId: string, text: string): Promise<PastePreview> {
  const empty = { items: [], skipped: 0 };
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) return { ok: false, message: "You're not signed in.", ...empty };
  const bad = checkInput(courseId, text);
  if (bad) return { ok: false, message: bad, ...empty };
  const result = planFor(student.id, courseId, text);
  if (!result) return { ok: false, message: "Course not found.", ...empty };
  if (!result.items.length)
    return {
      ok: false,
      message:
        "No scores found in that paste. Open the Grades page for this course, select everything (Ctrl+A), copy, and paste it here.",
      items: [],
      skipped: result.parsed.skipped,
    };
  return { ok: true, message: "", items: result.items, skipped: result.parsed.skipped };
}

export async function applyPastedGrades(courseId: string, text: string, keys: string[]): Promise<PasteApplied> {
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) return { ok: false, message: "You're not signed in." };
  const bad = checkInput(courseId, text);
  if (bad) return { ok: false, message: bad };
  if (!Array.isArray(keys) || keys.some((k) => typeof k !== "string")) return { ok: false, message: "Nothing ticked." };
  const result = planFor(student.id, courseId, text);
  if (!result) return { ok: false, message: "Course not found." };

  const chosen = new Set(keys);
  const todo = result.items.filter((i) => chosen.has(i.key) && i.kind !== "same" && i.kind !== "points");
  if (!todo.length) return { ok: false, message: "Nothing to save. Tick at least one row." };

  const now = new Date();
  let filled = 0;
  let added = 0;
  let excused = 0;
  db.transaction((tx) => {
    for (const i of todo) {
      if (i.assignmentId) {
        if (i.kind === "excused") {
          tx.update(assignments)
            .set({ score: null, status: "excused", gradedAt: null })
            .where(eq(assignments.id, i.assignmentId))
            .run();
          excused++;
        } else if (i.score !== null) {
          const set: Partial<typeof assignments.$inferInsert> = { score: i.score, status: "graded", gradedAt: now };
          if (!i.oldPoints) set.pointsPossible = i.points;
          tx.update(assignments).set(set).where(eq(assignments.id, i.assignmentId)).run();
          filled++;
        }
      } else if (i.kind === "new" && i.score !== null) {
        tx.insert(assignments)
          .values({
            courseId,
            categoryId: i.categoryId,
            title: i.title.slice(0, 160),
            pointsPossible: i.points,
            score: i.score,
            status: "graded",
            gradedAt: now,
            source: "manual",
          })
          .run();
        added++;
      }
    }
  });
  revalidatePath("/", "layout");
  refresh();

  const parts = [
    filled && `${filled} score${filled === 1 ? "" : "s"} saved`,
    added && `${added} assignment${added === 1 ? "" : "s"} added`,
    excused && `${excused} marked excused`,
  ].filter(Boolean);
  return { ok: true, message: parts.join(", ") + "." };
}
