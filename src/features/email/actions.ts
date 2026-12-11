"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { recordUse } from "@/shared/usage/usage";
import {
  GROUPS,
  applyTokenChoice,
  isCadence,
  pauseFor,
  resume,
  resubscribe,
  setCadence,
  setGroups,
  setRecapTime,
  studentForToken,
} from "./preferences";
import type { KindGroup } from "./kinds";

/** Settings → Alerts → Email: how often, what kinds, and when the recap comes. */
export async function saveEmailSettings(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const cadence = formData.get("cadence");
  if (isCadence(cadence)) setCadence(db, student.id, cadence, "user");
  const on = formData.getAll("group").filter((g): g is KindGroup => GROUPS.includes(g as KindGroup));
  setGroups(db, student.id, on);
  setRecapTime(db, student.id, Number(formData.get("recapDay")), Number(formData.get("recapHour")));
  resubscribe(db, student.id);
  recordUse(db, student.id, "email-settings");
  revalidatePath("/settings/alerts");
}

/** Pause all but account email for a while (7, 30 or 120 days), or end a pause. */
export async function pauseEmail(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const days = Number(formData.get("days"));
  if (Number.isInteger(days) && days > 0) pauseFor(db, student.id, days);
  else resume(db, student.id);
  revalidatePath("/settings/alerts");
}

/** Everything off except account email. */
export async function unsubscribeEverything(): Promise<void> {
  const student = await getCurrentStudent();
  const { unsubscribeAll } = await import("./preferences");
  unsubscribeAll(db, student.id);
  revalidatePath("/settings/alerts");
}

/** The no-sign-in page: one choice from the buttons. Nothing happens on a plain visit, only on the press. */
export async function chooseFromEmailLink(formData: FormData): Promise<void> {
  const token = formData.get("token");
  const choice = formData.get("choice");
  if (typeof token !== "string" || typeof choice !== "string") redirect("/unsubscribe");
  const studentId = studentForToken(db, token);
  if (!studentId || !applyTokenChoice(db, token, choice)) redirect("/unsubscribe");
  recordUse(db, studentId, "email-settings");
  redirect(`/unsubscribe?t=${encodeURIComponent(token)}&done=${encodeURIComponent(choice)}`);
}
