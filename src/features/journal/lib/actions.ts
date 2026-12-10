"use server";

/** Journal server actions: add, edit and delete an entry. Each acts only on the signed-in student's entries. */

import { refresh, revalidatePath } from "next/cache";
import { recordUse } from "@/shared/usage/usage";
import { z } from "zod";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent, withDemoReadsAllowed } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { journalInsights } from "@/features/insights/lib/drivers";
import { db } from "@/shared/db/client";
import { ymdInTz } from "@/shared/lib/dates";
import {
  addJournalEntry,
  checkJournalInput,
  deleteJournalEntry as removeEntry,
  updateJournalEntry as saveEntry,
} from "./journal";

function refreshStatistics() {
  revalidatePath("/gradebook");
  revalidatePath("/calendar");
  revalidatePath("/journal");
  revalidatePath("/");
  refresh();
}

export async function createJournalEntry(input: unknown): Promise<ActionResult & { id?: string }> {
  const student = await getCurrentStudent({ sandbox: true });
  const now = new Date();
  const check = checkJournalInput(input, ymdInTz(now, student.timezone));
  if (!check.ok) return { ok: false, message: check.message };
  const result = db.transaction((tx) => addJournalEntry(tx, student.id, check.value, now));
  if (!result.ok) return { ok: false, message: result.message };
  recordUse(db, student.id, "journal");
  refreshStatistics();
  return { ok: true, message: "Saved", id: result.id };
}

export async function updateJournalEntry(entryId: string, input: unknown): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const id = z.string().min(1).max(64).safeParse(entryId);
  if (!id.success) return { ok: false, message: "Entry not found." };
  const check = checkJournalInput(input, ymdInTz(new Date(), student.timezone));
  if (!check.ok) return { ok: false, message: check.message };
  const result = db.transaction((tx) => saveEntry(tx, student.id, id.data, check.value));
  if (!result.ok) return { ok: false, message: result.message };
  refreshStatistics();
  return { ok: true, message: "Saved" };
}

/**
 * What the journal shows so far, in one sentence ("Work after “Busy week” entries scores 6 points below your normal."),
 * or null until there is enough graded work after the entries. Read when the panel opens, so it costs nothing on a
 * page that never opens it. The maths is journalInsights, the same as the Statistics box.
 */
export async function getJournalPayoff(): Promise<string | null> {
  return withDemoReadsAllowed(journalTakeaway); // only reads
}

async function journalTakeaway(): Promise<string | null> {
  const ctx = await getStatisticsContext();
  if (ctx.journal.length === 0) return null;
  return journalInsights(ctx.courses, ctx.journal, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart })
    .takeaway;
}

export async function deleteJournalEntry(entryId: string): Promise<ActionResult> {
  const student = await getCurrentStudent({ sandbox: true });
  const id = z.string().min(1).max(64).safeParse(entryId);
  if (!id.success) return { ok: false, message: "Entry not found." };
  if (!db.transaction((tx) => removeEntry(tx, student.id, id.data))) return { ok: false, message: "Entry not found." };
  refreshStatistics();
  return { ok: true, message: "Deleted" };
}
