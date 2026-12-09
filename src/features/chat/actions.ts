"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { eq } from "drizzle-orm";
import { students } from "@/shared/db/schema";
import { clearChat } from "./data/messages";
import { runAction, type RunResult } from "./lib/do";

/** "New chat": forgets the saved conversation. */
export async function startNewChat(): Promise<void> {
  const student = await getCurrentStudent();
  clearChat(db, student.id);
  revalidatePath("/");
}

/** Settings: lets the Advisor search (or stops it searching) the student's journal notes. */
export async function setAdvisorJournal(on: boolean): Promise<void> {
  const student = await getCurrentStudent();
  db.update(students).set({ advisorUsesJournal: !!on }).where(eq(students.id, student.id)).run();
  revalidatePath("/settings/connections");
}

/** The student tapped a suggested action's button: re-check it against their own data, then do it. */
export async function runChatAction(action: unknown): Promise<RunResult> {
  const student = await getCurrentStudent();
  const result = runAction(db, student.id, action);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
