/**
 * Site-wide email engine settings (site_settings rows) and the per-kind admin overrides. No Next imports.
 *
 *   email_engine_mode   off (default) | dry_run (decides and logs, sends nothing) | admins_only | live
 *   email_weekly_budget budgeted emails in any 7 days at the "normal" cadence
 *   email_min_gap_hours hours between budgeted emails
 *   email_engine_lock   epoch ms until which a tick owns the engine (stops overlapping ticks)
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { emailKindSettings, siteSettings } from "@/shared/db/schema";
import { DEFAULTS } from "./kinds";
import type { KindOverride } from "./policy";

export const ENGINE_MODES = ["off", "dry_run", "admins_only", "live"] as const;
export type EngineMode = (typeof ENGINE_MODES)[number];

const MODE_KEY = "email_engine_mode";
const BUDGET_KEY = "email_weekly_budget";
const GAP_KEY = "email_min_gap_hours";
const LOCK_KEY = "email_engine_lock";

function read(db: Db, key: string): string | null {
  return db.select({ v: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).get()?.v ?? null;
}

function write(db: Db, key: string, value: string): void {
  db.insert(siteSettings)
    .values({ key, value })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } })
    .run();
}

export function getEngineMode(db: Db): EngineMode {
  const v = read(db, MODE_KEY);
  return (ENGINE_MODES as readonly string[]).includes(v ?? "") ? (v as EngineMode) : "off";
}

export function setEngineMode(db: Db, mode: EngineMode): void {
  write(db, MODE_KEY, mode);
}

const intOr = (v: string | null, fallback: number, min: number, max: number) => {
  if (v === null || v.trim() === "") return fallback;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

export const getWeeklyBudget = (db: Db) => intOr(read(db, BUDGET_KEY), DEFAULTS.weeklyBudget, 0, 7);
export const getMinGapHours = (db: Db) => intOr(read(db, GAP_KEY), DEFAULTS.minGapHours, 0, 240);

export function setBudget(db: Db, weekly: number, gapHours: number): void {
  write(db, BUDGET_KEY, String(intOr(String(weekly), DEFAULTS.weeklyBudget, 0, 7)));
  write(db, GAP_KEY, String(intOr(String(gapHours), DEFAULTS.minGapHours, 0, 240)));
}

export function getKindOverrides(db: Db): Record<string, KindOverride> {
  const out: Record<string, KindOverride> = {};
  for (const r of db.select().from(emailKindSettings).all())
    out[r.kind] = {
      enabled: r.enabled,
      minGapHours: r.minGapHours,
      maxPerWindow: r.maxPerWindow,
      windowDays: r.windowDays,
    };
  return out;
}

/** Takes the engine for `ms`. False when another tick still holds it. */
export function takeLock(db: Db, now: Date, ms = 10 * 60_000): boolean {
  const until = Number(read(db, LOCK_KEY) ?? 0);
  if (until > now.getTime()) return false;
  write(db, LOCK_KEY, String(now.getTime() + ms));
  return true;
}

export function releaseLock(db: Db): void {
  write(db, LOCK_KEY, "0");
}

/** Saves one kind's admin overrides (on/off, and optional own gap and cap; null or empty falls back to the default). */
export function setKindOverride(db: Db, kind: string, o: KindOverride): void {
  const values = {
    kind,
    enabled: o.enabled ?? true,
    minGapHours: o.minGapHours ?? null,
    maxPerWindow: o.maxPerWindow ?? null,
    windowDays: o.windowDays ?? null,
  };
  db.insert(emailKindSettings).values(values).onConflictDoUpdate({ target: emailKindSettings.kind, set: values }).run();
}
