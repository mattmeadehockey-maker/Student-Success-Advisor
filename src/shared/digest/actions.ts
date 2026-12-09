"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { recordUse } from "@/shared/usage/usage";
import { setDigest, unsubscribeStudent } from "./store";

/** Settings → Account: turn the weekly email on or off. */
export async function toggleDigest(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  setDigest(db, student.id, formData.get("enabled") === "yes");
  revalidatePath("/settings/account");
}

/** The unsubscribe page's button: works without signing in; the token in the emailed link is the key. */
export async function unsubscribeDigest(formData: FormData): Promise<void> {
  const token = formData.get("token");
  const studentId = typeof token === "string" ? unsubscribeStudent(db, token) : null;
  if (studentId) recordUse(db, studentId, "digest");
  redirect("/unsubscribe?done=1");
}
