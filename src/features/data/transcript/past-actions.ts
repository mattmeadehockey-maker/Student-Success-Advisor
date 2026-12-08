"use server";

/**
 * Server actions for entering past-semester information by hand (see past-edit.ts for what each does). Each checks
 * the signed-in student and validates on the server; none logs what was typed.
 */

import { z } from "zod";
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import {
  addPastCourse,
  checkPastCourse,
  removePastCourse,
  resetPastTermOrder,
  setPastTermOrder,
  trackPastCourse,
  updatePastCourse,
} from "./past-edit";

async function requireStudent() {
  const student = await getCurrentStudent();
  if (!student) throw new Error("You're not signed in.");
  return student;
}

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

const fields = (fd: FormData) => ({
  code: fd.get("code"),
  title: fd.get("title"),
  grade: fd.get("grade"),
  credits: fd.get("credits"),
  notes: fd.get("notes"),
});

/** Saves the grade, credits and note typed on a past course's card. */
export async function savePastCourse(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const rowId = String(formData.get("transcriptCourseId") ?? "");
  const input = checkPastCourse(fields(formData));
  if (!input.ok) return { ok: false, message: input.message };
  const saved = updatePastCourse(db, student.id, rowId, input.value);
  if (!saved.ok) return { ok: false, message: saved.message };
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/** Adds a course to a past semester, making the semester if it's new. */
export async function addPastCourseAction(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const input = checkPastCourse(fields(formData));
  if (!input.ok) return { ok: false, message: input.message };
  const added = addPastCourse(db, student.id, String(formData.get("term") ?? ""), input.value);
  if (!added.ok) return { ok: false, message: added.message };
  refreshEverywhere();
  return { ok: true, message: `Added ${input.value.code}.` };
}

/** Removes a course that was added by hand. */
export async function removePastCourseAction(rowId: string): Promise<ActionResult> {
  const student = await requireStudent();
  const removed = removePastCourse(db, student.id, String(rowId));
  if (!removed.ok) return { ok: false, message: removed.message };
  refreshEverywhere();
  return { ok: true, message: "Removed" };
}

/** Starts tracking a past course's assignments and scores, then opens its course page. */
export async function trackPastCourseAction(rowId: string): Promise<ActionResult> {
  const student = await requireStudent();
  const tracked = trackPastCourse(db, student.id, String(rowId));
  if (!tracked.ok) return { ok: false, message: tracked.message };
  revalidatePath("/", "layout");
  redirect(`/courses/${tracked.value}`);
}

/** Saves the order the past semesters were dragged into on the Gradebook's Courses tab. */
export async function setPastSemesterOrder(orderedIds: string[]): Promise<ActionResult> {
  const student = await requireStudent();
  const ids = z.array(z.string().min(1).max(64)).max(500).safeParse(orderedIds);
  if (!ids.success || !setPastTermOrder(db, student.id, ids.data))
    return { ok: false, message: "The list changed. Refresh and try again." };
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/** Puts the past semesters back newest first. */
export async function resetPastSemesterOrder(): Promise<ActionResult> {
  const student = await requireStudent();
  resetPastTermOrder(db, student.id);
  refreshEverywhere();
  return { ok: true, message: "Reset" };
}
