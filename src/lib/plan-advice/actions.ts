"use server";

/**
 * Plan server actions: mark a recommendation done or not useful, take the mark back, or turn it into a task.
 * Each acts only on the signed-in student's rows, and a task is only made from a confirmed preview.
 */

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/actions";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { ymdInTz } from "@/lib/dates";
import { PLAN_FEEDBACK_STATUSES } from "@/lib/db/schema";
import { addRecommendationToTasks, clearFeedback, setFeedback } from "./store";

function refreshPlan() {
  revalidatePath("/plan");
  revalidatePath("/", "layout");
  refresh();
}

const keySchema = z.string().min(1).max(200);

export async function markRecommendation(key: unknown, status: unknown): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const k = keySchema.safeParse(key);
  const s = z.enum(PLAN_FEEDBACK_STATUSES).safeParse(status);
  if (!k.success || !s.success) return { ok: false, message: "Recommendation not found." };
  const result = setFeedback(db, student.id, k.data, s.data);
  if (!result.ok) return result;
  refreshPlan();
  return { ok: true, message: s.data === "done" ? "Marked done" : "Got it. It won't come back for a few weeks." };
}

export async function undoRecommendation(key: unknown): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const k = keySchema.safeParse(key);
  if (!k.success) return { ok: false, message: "Recommendation not found." };
  clearFeedback(db, student.id, k.data);
  refreshPlan();
  return { ok: true, message: "Undone" };
}

/** Called from the preview dialog's Confirm button: nothing is created before it. */
export async function addRecommendationTask(key: unknown, input: unknown): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const k = keySchema.safeParse(key);
  if (!k.success) return { ok: false, message: "Recommendation not found." };
  const today = ymdInTz(new Date(), student.timezone);
  const result = db.transaction((tx) => addRecommendationToTasks(tx, student.id, k.data, input, today));
  if (!result.ok) return { ok: false, message: result.message };
  refreshPlan();
  return { ok: true, message: "Added to your tasks" };
}
