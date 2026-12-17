"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/shared/auth/admin";
import { db } from "@/shared/db/client";
import { KINDS } from "./kinds";
import { studentIdsInStage } from "./admin-queries";
import { ENGINE_MODES, setBudget, setEngineMode, setKindOverride, type EngineMode } from "./settings";
import { bulkTag, normalizeTag, TAG_PATTERN } from "./tags";
import { STAGES } from "./segments";

const num = (v: FormDataEntryValue | null): number | null => {
  const s = typeof v === "string" ? v.trim() : "";
  if (s === "") return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : null;
};

/** The engine's mode: off, dry run, admins only or live. */
export async function adminSetMode(formData: FormData): Promise<void> {
  await requireOwner();
  const mode = formData.get("mode");
  if ((ENGINE_MODES as readonly string[]).includes(String(mode))) setEngineMode(db, mode as EngineMode);
  revalidatePath("/owner/email");
}

export async function adminSetBudget(formData: FormData): Promise<void> {
  await requireOwner();
  const weekly = num(formData.get("weekly"));
  const gap = num(formData.get("gap"));
  if (weekly !== null && gap !== null) setBudget(db, weekly, gap);
  revalidatePath("/owner/email");
}

export async function adminSetKind(formData: FormData): Promise<void> {
  await requireOwner();
  const kind = String(formData.get("kind"));
  if (!KINDS.some((k) => k.key === kind)) return;
  setKindOverride(db, kind, {
    enabled: formData.get("enabled") === "on",
    minGapHours: num(formData.get("gap")),
    maxPerWindow: num(formData.get("max")),
    windowDays: num(formData.get("days")),
  });
  revalidatePath("/owner/email");
}

/** Tag (or untag) every student currently in a stage. */
export async function adminBulkTag(formData: FormData): Promise<void> {
  const admin = await requireOwner();
  const stage = String(formData.get("stage"));
  const tag = normalizeTag(String(formData.get("tag") ?? ""));
  if (!(STAGES as readonly string[]).includes(stage) || !TAG_PATTERN.test(tag)) return;
  bulkTag(db, studentIdsInStage(db, stage), tag, formData.get("remove") !== "on", admin.username);
  revalidatePath("/owner/email");
}
