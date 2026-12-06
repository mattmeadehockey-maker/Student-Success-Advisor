"use server";

import { refresh } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { suggestSubtasksIfNeeded } from "./service";

/**
 * Called from the Today screen after it renders: fetches Claude's sub-tasks
 * for big items that only have template steps, then refreshes if anything
 * changed. Does nothing without an API key.
 */
export async function refinePlan(): Promise<{ updated: boolean }> {
  const student = await getCurrentStudent();
  if (!student) return { updated: false };
  const stored = await suggestSubtasksIfNeeded(student.id);
  if (stored > 0) refresh();
  return { updated: stored > 0 };
}
