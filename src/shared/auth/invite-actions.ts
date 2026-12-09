"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import { cancelStudentInvite, createStudentInvite } from "./invites";

export type InviteLinkResult = { ok: true; url: string } | { ok: false; message: string } | null;

/** Settings → Account: make a link for a classmate. The link is shown once (only its hash is kept). */
export async function makeInviteLink(): Promise<InviteLinkResult> {
  const student = await getCurrentStudent();
  const made = createStudentInvite(db, student.id);
  if (!made.ok) return made;
  revalidatePath("/settings/account");
  return { ok: true, url: appLink(emailConfig(), "/signup", { invite: made.code }) };
}

export async function cancelInviteLink(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const id = formData.get("id");
  if (typeof id === "string") cancelStudentInvite(db, student.id, id);
  revalidatePath("/settings/account");
}
