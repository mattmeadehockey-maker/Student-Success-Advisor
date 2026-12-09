"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { students } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { NOTIFICATION_CHOICES } from "./due";
import { markAllRead, markRead } from "./store";

export async function markNotificationRead(id: string): Promise<void> {
  const parsed = z.string().min(1).max(100).parse(id);
  const student = await getCurrentStudent();
  markRead(db, student.id, parsed);
  revalidatePath("/", "layout");
}

export async function markAllNotificationsRead(): Promise<void> {
  const student = await getCurrentStudent();
  markAllRead(db, student.id);
  revalidatePath("/", "layout");
}

/** Settings → Account: which kinds of notification to show. Each ticked box is a kind kept on; the rest are turned off. */
export async function saveNotificationChoices(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  const on = new Set(formData.getAll("on").map(String));
  const off = NOTIFICATION_CHOICES.map((c) => c.kind).filter((k) => !on.has(k));
  db.update(students).set({ notificationsOff: off }).where(eq(students.id, student.id)).run();
  revalidatePath("/", "layout");
}
