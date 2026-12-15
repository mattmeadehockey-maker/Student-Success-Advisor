"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { cancelStudentInvite } from "./invites";

export type InviteLinkResult = { ok: true; url: string } | { ok: false; message: string } | null;

/**
 * Classmate invite links are off: a student invited that way would be an individual, and new individual accounts are
 * frozen (restructure plan D1). Students join through their institution's invite link or school sign-in. The
 * Owner can still make a one-off code for a single person (Owner → People).
 */
export async function makeInviteLink(): Promise<InviteLinkResult> {
  await getCurrentStudent();
  return {
    ok: false,
    message: "Invite links for classmates are switched off. Ask your advising office for the join link.",
  };
}

export async function cancelInviteLink(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const id = formData.get("id");
  if (typeof id === "string") cancelStudentInvite(db, student.id, id);
  revalidatePath("/settings/account");
}
