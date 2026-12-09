"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { addFeedback, recordPulse, toggleVote } from "@/shared/feedback/feedback";

export type FeedbackResult = { ok: boolean; message: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** Free feedback or a feature idea from the signed-in student. */
export async function sendFeedback(_prev: FeedbackResult, formData: FormData): Promise<FeedbackResult> {
  const student = await getCurrentStudent();
  const kind = text(formData, "kind") === "idea" ? "idea" : "feedback";
  const r = addFeedback(db, student.id, kind, text(formData, "message"));
  if (!r.ok) return r;
  revalidatePath("/feedback");
  return {
    ok: true,
    message: kind === "idea" ? "Thanks! Your idea is on the list." : "Thanks, that goes straight to the owner.",
  };
}

export async function voteIdea(ideaId: string): Promise<void> {
  const student = await getCurrentStudent();
  toggleVote(db, student.id, String(ideaId).slice(0, 64));
  revalidatePath("/feedback");
}

/** The one-question pulse: a 1 to 5 rating, or null for "not now" (so it isn't asked again soon). */
export async function answerPulse(rating: number | null): Promise<void> {
  const student = await getCurrentStudent();
  recordPulse(db, student.id, rating === null ? null : Number(rating));
  revalidatePath("/", "layout");
}
