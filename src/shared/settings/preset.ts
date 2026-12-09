/** Applying a school preset to a student's saved settings. No Next imports, so tests use an in-memory database. */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { BABSON_PRESET, planPreset, type PresetPlan } from "@/shared/gpa/presets";

export function babsonPlan(db: Db, studentId: string): PresetPlan | null {
  const s = db
    .select({ honors: students.honorsCutoffs, credits: students.creditsRequired })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  return s ? planPreset({ honors: s.honors, creditsRequired: s.credits }, BABSON_PRESET) : null;
}

/** Saves the preset's lines and credits. Returns what changed. */
export function applyBabson(db: Db, studentId: string): PresetPlan | null {
  const plan = babsonPlan(db, studentId);
  if (!plan || plan.upToDate) return plan;
  db.update(students)
    .set({ honorsCutoffs: plan.honors, creditsRequired: plan.creditsRequired })
    .where(eq(students.id, studentId))
    .run();
  return plan;
}

/**
 * Applies the preset by itself for a student who says they're at Babson and has not touched either setting (so there
 * is nothing to overwrite). Anyone who has set something is left alone and can use the button on Grades & GPA.
 */
export function autoApplyBabson(db: Db, studentId: string): boolean {
  const s = db
    .select({ honors: students.honorsCutoffs, credits: students.creditsRequired })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  if (!s || s.honors !== null || s.credits !== null) return false;
  applyBabson(db, studentId);
  return true;
}
