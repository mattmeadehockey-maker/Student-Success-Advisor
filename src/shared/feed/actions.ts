"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import { createFeed, revokeFeed } from "./feed";

export type FeedResult = { ok: true; url: string } | { ok: false; message: string } | null;

/** Settings → Account: make a new calendar link (ending any earlier one). The address is shown once. */
export async function createCalendarFeed(): Promise<FeedResult> {
  const student = await getCurrentStudent();
  const token = createFeed(db, student.id);
  revalidatePath("/settings/account");
  return { ok: true, url: appLink(emailConfig(), `/feeds/${token}.ics`) };
}

/** Settings → Account: stop the calendar link working. */
export async function revokeCalendarFeed(): Promise<void> {
  const student = await getCurrentStudent();
  revokeFeed(db, student.id);
  revalidatePath("/settings/account");
}
