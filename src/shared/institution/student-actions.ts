"use server";

/** A student's own actions about their advisor: share something, withdraw it, clear an announcement. */

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { markAnnouncementRead, shareWithAdvisor, withdrawShared } from "./announcements";
import { advisorOf } from "./assignments";
import { setTaskDone } from "./tasks";

export type ShareResult = { ok: boolean; message: string };

export async function shareJournalEntry(entryId: string): Promise<ShareResult> {
  const student = await getCurrentStudent();
  if (!advisorOf(db, student.id)) return { ok: false, message: "You don't have an advisor yet." };
  const r = shareWithAdvisor(db, student.id, { kind: "journal_entry", sourceId: String(entryId) });
  if (!r.ok) return r;
  revalidatePath("/settings/privacy");
  return { ok: true, message: "Shared with your advisor. You can withdraw it in Settings → Privacy." };
}

export async function shareNote(_p: ShareResult | null, fd: FormData): Promise<ShareResult> {
  const student = await getCurrentStudent();
  if (!advisorOf(db, student.id)) return { ok: false, message: "You don't have an advisor yet." };
  const body = typeof fd.get("body") === "string" ? (fd.get("body") as string) : "";
  const r = shareWithAdvisor(db, student.id, { kind: "note", body });
  if (!r.ok) return r;
  revalidatePath("/settings/privacy");
  return { ok: true, message: "Sent. You can withdraw it below." };
}

export async function withdrawSharedItem(_p: ShareResult | null, fd: FormData): Promise<ShareResult> {
  const student = await getCurrentStudent();
  withdrawShared(db, student.id, typeof fd.get("id") === "string" ? (fd.get("id") as string) : "");
  revalidatePath("/settings/privacy");
  return { ok: true, message: "Withdrawn. Your advisor can no longer see it." };
}

export async function dismissAnnouncement(id: string): Promise<void> {
  const student = await getCurrentStudent();
  markAnnouncementRead(db, student.id, String(id));
  revalidatePath("/");
  revalidatePath("/announcements");
}

/** The student marks a task from their advisor done, or takes that back. */
export async function toggleTask(id: string, done: boolean): Promise<void> {
  const student = await getCurrentStudent();
  setTaskDone(db, student.id, String(id), !!done);
  revalidatePath("/");
  revalidatePath("/announcements");
  revalidatePath("/advising");
}
