"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentStudent, withDemoReadsAllowed } from "@/shared/data/courses";
import { isVisitorDemo } from "@/shared/data/demo-store";
import { db } from "@/shared/db/client";
import { clearAll, clearOne, dismiss, importKeys, restore, restoreAll } from "./store";

const key = z.string().min(1).max(200);
const dismissInput = z.object({
  key,
  title: z.string().min(1).max(200),
  detail: z.string().max(600).nullish(),
  href: z
    .string()
    .max(300)
    .refine((h) => h.startsWith("/") && !h.startsWith("//"), "Must be a path on this site")
    .nullish(),
});

/** Saves a dismissed warning to the account. Settings lists it; the page it came from hides it. */
export async function dismissWarning(input: z.input<typeof dismissInput>): Promise<void> {
  const parsed = dismissInput.parse(input);
  const student = await getCurrentStudent();
  dismiss(db, student.id, parsed);
  revalidatePath("/settings");
}

export async function restoreWarning(warningKey: string): Promise<void> {
  const k = key.parse(warningKey);
  const student = await getCurrentStudent();
  restore(db, student.id, k);
  revalidatePath("/", "layout");
}

export async function clearWarning(warningKey: string): Promise<void> {
  const k = key.parse(warningKey);
  const student = await getCurrentStudent();
  clearOne(db, student.id, k);
  revalidatePath("/settings");
}

export async function clearAllWarnings(): Promise<void> {
  const student = await getCurrentStudent();
  clearAll(db, student.id);
  revalidatePath("/settings");
}

export async function restoreAllWarnings(): Promise<void> {
  const student = await getCurrentStudent();
  restoreAll(db, student.id);
  revalidatePath("/", "layout");
}

/** Uploads dismissals made in this browser before they were saved to the account. */
export async function importLocalDismissals(keys: string[]): Promise<void> {
  const parsed = z.array(key).max(200).parse(keys);
  if (parsed.length === 0) return;
  // Runs by itself on every page; for a demo visitor it just saves nothing.
  const student = await withDemoReadsAllowed(getCurrentStudent);
  if (isVisitorDemo(student)) return;
  importKeys(db, student.id, parsed);
  revalidatePath("/settings");
}
