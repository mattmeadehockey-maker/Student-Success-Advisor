"use server";

/** Saving and removing habits. Each acts only on the signed-in student's journal. */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { db } from "@/shared/db/client";
import { removeSavedHabit, saveHabitEntry } from "@/features/journal/lib/journal";
import { recordUse } from "@/shared/usage/usage";
import { personalHabitsFor } from "./data/habits";
import { bankHabit } from "./lib/habit-bank";

const id = z.string().min(1).max(64);

/**
 * Saves the habit card's habit to the journal (My habits). The text is looked up again on the server from the id, so a
 * request can only save a real habit, never text of its own.
 */
export async function saveHabit(habitId: string, semesterId?: string): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const hid = id.safeParse(habitId);
  if (!hid.success) return { ok: false, message: "That habit wasn't found." };
  let habit = bankHabit(hid.data);
  if (!habit && hid.data.startsWith("personal-")) {
    const sem = id.safeParse(semesterId);
    const ctx = await getStatisticsContext(sem.success ? sem.data : undefined);
    habit = personalHabitsFor(ctx).find((h) => h.id === hid.data);
  }
  if (!habit) return { ok: false, message: "That habit wasn't found." };
  const result = saveHabitEntry(db, student.id, habit);
  if (!result.ok) return result;
  recordUse(db, student.id, "journal");
  // No revalidation needed: the Journal page loads fresh when opened.
  return { ok: true, message: "Saved" };
}

export async function removeHabit(entryId: string): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const eid = id.safeParse(entryId);
  if (!eid.success || !removeSavedHabit(db, student.id, eid.data)) return { ok: false, message: "Habit not found." };
  revalidatePath("/journal");
  revalidatePath("/");
  return { ok: true, message: "Removed" };
}
