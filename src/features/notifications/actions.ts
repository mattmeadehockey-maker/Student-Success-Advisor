"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { NOTIFICATION_CHOICES } from "./due";
import { PUSH_KINDS, removeSubscription, saveSubscription, setSubscriptionKinds } from "./push";
import { deleteAllRead, deleteNotification, markAllRead, markRead } from "./store";

export async function markNotificationRead(id: string): Promise<void> {
  const parsed = z.string().min(1).max(100).parse(id);
  const student = await getCurrentStudent({ sandbox: true });
  markRead(db, student.id, parsed);
  revalidatePath("/", "layout");
}

export async function deleteNotificationForGood(id: string): Promise<void> {
  const parsed = z.string().min(1).max(100).parse(id);
  const student = await getCurrentStudent({ sandbox: true });
  deleteNotification(db, student.id, parsed);
  revalidatePath("/", "layout");
}

export async function deleteReadNotifications(): Promise<void> {
  const student = await getCurrentStudent({ sandbox: true });
  deleteAllRead(db, student.id);
  revalidatePath("/", "layout");
}

export async function markAllNotificationsRead(): Promise<void> {
  const student = await getCurrentStudent({ sandbox: true });
  markAllRead(db, student.id);
  revalidatePath("/", "layout");
}

/** Settings → Account: which kinds of notification to show. Each ticked box is a kind kept on; the rest are turned off. */
export async function saveNotificationChoices(formData: FormData): Promise<void> {
  const student = await getCurrentStudent({ sandbox: true });
  const on = new Set(formData.getAll("on").map(String));
  const off = NOTIFICATION_CHOICES.map((c) => c.kind).filter((k) => !on.has(k));
  db.update(students).set({ notificationsOff: off }).where(eq(students.id, student.id)).run();
  revalidatePath("/", "layout");
}

const deviceInput = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});
const kindsInput = z.array(z.enum(PUSH_KINDS)).max(PUSH_KINDS.length);

/** Settings → Account: this device agreed to phone alerts for the kinds given. */
export async function enablePush(device: unknown, kinds: unknown): Promise<{ ok: boolean }> {
  const student = await getCurrentStudent();
  const d = deviceInput.safeParse(device);
  const k = kindsInput.safeParse(kinds);
  if (!d.success || !k.success) return { ok: false };
  saveSubscription(db, student.id, d.data, k.data);
  revalidatePath("/settings/account");
  return { ok: true };
}

export async function disablePush(endpoint: unknown): Promise<{ ok: boolean }> {
  const student = await getCurrentStudent();
  const e = z.string().max(1000).safeParse(endpoint);
  if (!e.success) return { ok: false };
  removeSubscription(db, student.id, e.data);
  revalidatePath("/settings/account");
  return { ok: true };
}

export async function changePushKinds(endpoint: unknown, kinds: unknown): Promise<{ ok: boolean }> {
  const student = await getCurrentStudent();
  const e = z.string().max(1000).safeParse(endpoint);
  const k = kindsInput.safeParse(kinds);
  if (!e.success || !k.success) return { ok: false };
  setSubscriptionKinds(db, student.id, e.data, k.data);
  revalidatePath("/settings/account");
  return { ok: true };
}
