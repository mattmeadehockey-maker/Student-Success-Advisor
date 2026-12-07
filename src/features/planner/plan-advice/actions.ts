"use server";

/**
 * Plan server actions: mark a recommendation done or not useful, take the mark back, or turn it into a task.
 * Each acts only on the signed-in student's rows, and a task is only made from a confirmed preview.
 */

import { refresh, revalidatePath } from "next/cache";
import { recordUse } from "@/shared/usage/usage";
import { z } from "zod";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { getPlanInputs } from "@/features/planner/data/plan";
import { formatTime, ymdInTz } from "@/shared/lib/dates";
import { PLAN_FEEDBACK_STATUSES } from "@/shared/db/schema";
import { nextRefreshAt } from "./refresh";
import { rebuildPlan } from "./service";
import { isStale, loadSavedPlan } from "./snapshots";
import { addRecommendationToTasks, clearFeedback, setFeedback } from "./store";

function refreshPlan() {
  revalidatePath("/courses");
  revalidatePath("/planner", "layout");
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

/** Rebuilds the plan if it is out of date. Called by the page after it shows the saved plan. */
export async function updatePlanIfStale(): Promise<ActionResult> {
  const { student, inputs } = await getPlanInputs();
  if (!isStale(loadSavedPlan(db, student.id), inputs)) return { ok: true, message: "Up to date" };
  const generated = await rebuildPlan(student.id, inputs);
  refreshPlan();
  return { ok: true, message: generated.note ?? "Updated" };
}

/** The Refresh button: rebuilds the plan, at most once an hour. */
export async function refreshPlanNow(): Promise<ActionResult> {
  const { student, inputs } = await getPlanInputs();
  const saved = loadSavedPlan(db, student.id);
  const wait = saved ? nextRefreshAt(saved.generatedAt, inputs.now) : null;
  if (wait)
    return {
      ok: false,
      message: `Your plan was just updated. You can refresh again at ${formatTime(wait, inputs.timeZone)}.`,
    };
  const generated = await rebuildPlan(student.id, inputs);
  recordUse(db, student.id, "plan");
  refreshPlan();
  return { ok: true, message: generated.note ?? "Updated" };
}
