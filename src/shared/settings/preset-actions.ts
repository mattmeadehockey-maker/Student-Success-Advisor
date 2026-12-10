"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { applyBabson } from "./preset";

/** Settings → Grades & GPA: "Apply Babson preset". The page showed the changes first. */
export async function applyBabsonPreset(): Promise<void> {
  const student = await getCurrentStudent({ sandbox: true });
  applyBabson(db, student.id);
  revalidatePath("/settings/grading");
  revalidatePath("/gradebook", "layout");
}
