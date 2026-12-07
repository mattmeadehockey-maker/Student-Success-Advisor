"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { parseProfile, saveProfile, skipProfile } from "./lib/profile";

/** Saves the optional "tell us about yourself" answers from Home, and closes the card. */
export async function saveProfileAnswers(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  saveProfile(db, student.id, parseProfile(formData));
  revalidatePath("/");
  return { ok: true, message: "Thanks!" };
}

export async function skipProfileCard(): Promise<ActionResult> {
  const student = await getCurrentStudent();
  skipProfile(db, student.id);
  revalidatePath("/");
  return { ok: true, message: "Skipped" };
}
