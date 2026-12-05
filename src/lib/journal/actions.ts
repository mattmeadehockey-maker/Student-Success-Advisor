"use server";

/** Journal server actions: add, edit and delete an entry. Each acts only on the signed-in student's entries. */

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/lib/actions";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { ymdInTz } from "@/lib/dates";
import {
  addJournalEntry,
  checkJournalInput,
  deleteJournalEntry as removeEntry,
  updateJournalEntry as saveEntry,
} from "./journal";

function refreshStatistics() {
  revalidatePath("/statistics");
  revalidatePath("/plan");
  refresh();
}

export async function createJournalEntry(input: unknown): Promise<ActionResult & { id?: string }> {
  const student = await getCurrentStudent();
  const now = new Date();
  const check = checkJournalInput(input, ymdInTz(now, student.timezone));
  if (!check.ok) return { ok: false, message: check.message };
  const result = db.transaction((tx) => addJournalEntry(tx, student.id, check.value, now));
  if (!result.ok) return { ok: false, message: result.message };
  refreshStatistics();
  return { ok: true, message: "Saved", id: result.id };
}

export async function updateJournalEntry(entryId: string, input: unknown): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const id = z.string().min(1).max(64).safeParse(entryId);
  if (!id.success) return { ok: false, message: "Entry not found." };
  const check = checkJournalInput(input, ymdInTz(new Date(), student.timezone));
  if (!check.ok) return { ok: false, message: check.message };
  const result = db.transaction((tx) => saveEntry(tx, student.id, id.data, check.value));
  if (!result.ok) return { ok: false, message: result.message };
  refreshStatistics();
  return { ok: true, message: "Saved" };
}

export async function deleteJournalEntry(entryId: string): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const id = z.string().min(1).max(64).safeParse(entryId);
  if (!id.success) return { ok: false, message: "Entry not found." };
  if (!db.transaction((tx) => removeEntry(tx, student.id, id.data))) return { ok: false, message: "Entry not found." };
  refreshStatistics();
  return { ok: true, message: "Deleted" };
}
