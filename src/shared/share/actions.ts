"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import { createShareLink, revokeShareLink } from "./links";

export type ShareResult = { ok: true; url: string; expiresAt: number } | { ok: false; message: string } | null;

/** Settings → Privacy: make a read-only link that works for seven days. The address is shown once. */
export async function createGradesLink(): Promise<ShareResult> {
  const student = await getCurrentStudent();
  const made = createShareLink(db, student.id);
  if (!made) return { ok: false, message: "You have five links in use. Stop one before making another." };
  revalidatePath("/settings/privacy");
  return { ok: true, url: appLink(emailConfig(), `/share/${made.token}`), expiresAt: made.expiresAt.getTime() };
}

/** Settings → Privacy: end one of your links at once. */
export async function stopGradesLink(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const id = formData.get("id");
  if (typeof id === "string") revokeShareLink(db, student.id, id);
  revalidatePath("/settings/privacy");
}
