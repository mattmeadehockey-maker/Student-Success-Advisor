"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { parseProfile, saveProfile } from "./lib/profile";

/** Saves the optional "tell us about yourself" answers from Settings. */
export async function saveProfileAnswers(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  saveProfile(db, student.id, parseProfile(formData));
  revalidatePath("/settings/account");
  return { ok: true, message: "Saved" };
}
