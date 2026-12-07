"use server";

/** Settings → Links & API connectors: save, check and remove the student's own Gemini API key. Never returns the key. */

import { refresh, revalidatePath } from "next/cache";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { saveGeminiKey } from "@/shared/integrations/gemini-store";
import { getSecretKey } from "@/shared/secrets/key";
import { checkGeminiKey } from "./key";
import { verifyGeminiKey } from "./verify";

function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

export async function saveGeminiApiKey(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const raw = formData.get("apiKey");
  const check = checkGeminiKey(typeof raw === "string" ? raw : "");
  if (!check.ok) return { ok: false, message: check.message };
  const live = await verifyGeminiKey(check.key);
  if (!live.ok) return { ok: false, message: live.message };
  saveGeminiKey(db, student.id, getSecretKey(), check.key);
  refreshEverywhere();
  return { ok: true, message: "Saved. Your key works." };
}

export async function removeGeminiApiKey(): Promise<ActionResult> {
  const student = await getCurrentStudent();
  saveGeminiKey(db, student.id, getSecretKey(), null);
  refreshEverywhere();
  return { ok: true, message: "Removed." };
}
