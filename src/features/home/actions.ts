"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { isBabsonSchool } from "@/shared/gpa/presets";
import { autoApplyBabson } from "@/shared/settings/preset";
import { parseProfile, saveProfile } from "./lib/profile";

/** Saves the optional "tell us about yourself" answers from Settings. */
export async function saveProfileAnswers(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const profile = parseProfile(formData);
  saveProfile(db, student.id, profile);
  // Someone who says they are at Babson and has set nothing yet gets the Babson lines and credits filled in.
  if (isBabsonSchool(profile.school) && autoApplyBabson(db, student.id)) revalidatePath("/settings/grading");
  revalidatePath("/settings/account");
  return { ok: true, message: "Saved" };
}
