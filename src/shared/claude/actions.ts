"use server";

/** Settings → Links & API connectors: save, check and remove the student's own Claude API key. Never returns the key. */

import { refresh, revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { saveClaudeKey } from "@/shared/integrations/claude-store";
import { getSecretKey } from "@/shared/secrets/key";
import { checkClaudeKey } from "./key";
import { verifyClaudeKey } from "./verify";

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

export async function saveClaudeApiKey(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const raw = formData.get("apiKey");
  const check = checkClaudeKey(typeof raw === "string" ? raw : "");
  if (!check.ok) return { ok: false, message: check.message };
  const live = await verifyClaudeKey(check.key);
  if (!live.ok) return { ok: false, message: live.message };
  saveClaudeKey(db, student.id, getSecretKey(), check.key);
  refreshEverywhere();
  return { ok: true, message: "Saved. Your key works." };
}

export async function removeClaudeApiKey(): Promise<ActionResult> {
  const student = await getCurrentStudent();
  saveClaudeKey(db, student.id, getSecretKey(), null);
  refreshEverywhere();
  return { ok: true, message: "Removed." };
}
