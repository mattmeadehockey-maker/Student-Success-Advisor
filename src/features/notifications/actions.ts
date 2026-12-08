"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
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
