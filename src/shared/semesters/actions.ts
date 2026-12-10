"use server";

/** Semester server actions: add, rename and reorder. Each acts only on the signed-in student's semesters. */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { semesters } from "@/shared/db/schema";
import { addSemester, checkSemesterName, reorderSemesters } from "./semesters";

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

export async function createSemester(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const check = checkSemesterName(db, student.id, String(formData.get("name") ?? ""));
  if (!check.ok) return { ok: false, message: check.message };
  db.transaction((tx) => addSemester(tx, student.id, check.name));
  refreshEverywhere();
  return { ok: true, message: "Added" };
}

export async function renameSemester(semesterId: string, name: string): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const id = z.string().min(1).max(64).safeParse(semesterId);
  if (!id.success) return { ok: false, message: "Semester not found." };
  const own = db
    .select({ id: semesters.id })
    .from(semesters)
    .where(and(eq(semesters.id, id.data), eq(semesters.studentId, student.id)))
    .get();
  if (!own) return { ok: false, message: "Semester not found." };
  const check = checkSemesterName(db, student.id, String(name), own.id);
  if (!check.ok) return { ok: false, message: check.message };
  db.update(semesters).set({ name: check.name }).where(eq(semesters.id, own.id)).run();
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

export async function setSemesterOrder(orderedIds: string[]): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const ids = z.array(z.string().min(1).max(64)).max(500).safeParse(orderedIds);
  if (!ids.success) return { ok: false, message: "Invalid order." };
  const ok = db.transaction((tx) => reorderSemesters(tx, student.id, ids.data));
  if (!ok) return { ok: false, message: "The list changed. Refresh and try again." };
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}
