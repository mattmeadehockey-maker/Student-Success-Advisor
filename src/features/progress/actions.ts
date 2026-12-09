"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { students } from "@/shared/db/schema";

/** Settings → Account: show or hide the "Weeks on track" line. */
export async function saveShowStreak(formData: FormData): Promise<void> {
  const student = await getCurrentStudent();
  db.update(students)
    .set({ showStreak: formData.get("show") === "yes" })
    .where(eq(students.id, student.id))
    .run();
  revalidatePath("/journal");
  revalidatePath("/settings/account");
}
