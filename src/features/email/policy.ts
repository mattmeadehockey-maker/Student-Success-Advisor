/**
 * The rules that decide which email, if any, one student gets right now. Pure: the caller passes everything it needs
 * (the clock, their settings, what was sent before, what could be sent) and gets back one choice plus the reason for
 * every email that was held back. No database, no Next imports.
 *
 * Principles (docs/email-notifications-plan.md section 1): a small budget, quiet hours, nothing to people who just
 * visited, nothing to people who opted out, and when several emails qualify only the most valuable one goes.
 */

import { CADENCE_INFO, DEFAULTS, kindDef, type Cadence, type KindDef } from "./kinds";
import type { Candidate, SkipReason } from "./types";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

export interface PolicyPrefs {
  cadence: Cadence;
  kindsOff: string[];
  pausedUntil: Date | null;
  unsubscribedAt: Date | null;
  recapDay: number | null;
  recapHour: number | null;
}

/** An email already sent (or, in a dry run, pretended) to this student. */
export interface SentRecord {
  kind: string;
  dedupeKey: string;
  at: Date;
}

export interface KindOverride {
  enabled?: boolean;
  minGapHours?: number | null;
  maxPerWindow?: number | null;
  windowDays?: number | null;
}

export interface PolicyInput {
  now: Date;
  timeZone: string;
  prefs: PolicyPrefs;
  /** The address bounced or complained. */
  suppressed: boolean;
  /** Admin tags: "test" ignores the limits, "do_not_email" blocks everything. */
  tags: string[];
  lastActiveAt: Date | null;
  /** True when no semester is in progress. */
  betweenTerms: boolean;
  history: SentRecord[];
  kindOverrides: Record<string, KindOverride>;
  /** Budgeted emails in any 7 days at the "normal" cadence (site setting). */
  weeklyBudget?: number;
  /** Hours between budgeted emails (site setting). */
  minGapHours?: number;
  candidates: Candidate[];
}

export interface Decision {
  candidate: Candidate;
  outcome: "send" | "skip";
  reason?: SkipReason;
}

export interface PolicyResult {
  send: Candidate | null;
  decisions: Decision[];
}

/** Skip reasons that only mean "not now" and are not worth a log line every 15 minutes. */
export const QUIET_REASONS: ReadonlySet<SkipReason> = new Set(["quiet_hours", "schedule", "outranked", "duplicate"]);

/** The student's local weekday (0 = Sunday) and hour (0-23). An unknown time zone falls back to New York. */
export function localClock(now: Date, timeZone: string): { weekday: number; hour: number } {
  const read = (tz: string) =>
    new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", hourCycle: "h23", timeZone: tz })
      .formatToParts(now)
      .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  let parts: Record<string, string>;
  try {
    parts = read(timeZone);
  } catch {
    parts = read("America/New_York");
  }
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return { weekday, hour: Number(parts.hour) % 24 };
}

function budgetFor(cadence: Cadence, weeklyBudget: number): { max: number; days: number } {
  if (cadence === "minimal") return { max: 1, days: 14 };
  if (cadence === "normal") return { max: weeklyBudget, days: 7 };
  return { max: CADENCE_INFO[cadence].weeklyBudget, days: 7 };
}

function blocked(def: KindDef, c: Candidate, i: PolicyInput): SkipReason | null {
  const service = def.class === "service";
  const test = i.tags.includes("test");
  const ov = i.kindOverrides[def.key] ?? {};
  const nowMs = i.now.getTime();

  if (i.suppressed) return "suppressed";
  if (i.prefs.unsubscribedAt) return "unsubscribed";
  if (i.tags.includes("do_not_email")) return "tag_blocked";
  if (!service && i.prefs.pausedUntil && i.prefs.pausedUntil.getTime() > nowMs) return "paused";
  if (!service && i.prefs.kindsOff.includes(def.key)) return "kind_off";
  if (ov.enabled === false) return "kind_disabled";
  if (i.history.some((h) => h.dedupeKey === c.dedupeKey)) return "duplicate";
  if (test) return null;

  if (!service) {
    if (i.prefs.cadence === "off" || !def.cadences.includes(i.prefs.cadence as "normal" | "light" | "minimal"))
      return "cadence";
    if (i.lastActiveAt && nowMs - i.lastActiveAt.getTime() > DEFAULTS.lapsedAfterDays * DAY) return "lapsed";
    if (def.pausesBetweenTerms && i.betweenTerms) return "between_terms";
    if (def.nudge && i.lastActiveAt && nowMs - i.lastActiveAt.getTime() < DEFAULTS.recentlyActiveHours * HOUR)
      return "recently_active";
    if (c.pushDelivered) return "push_delivered";
  }

  const clock = localClock(i.now, i.timeZone);
  if (def.key === "weekly_recap") {
    const day = i.prefs.recapDay ?? DEFAULTS.recapDay;
    const hour = i.prefs.recapHour ?? DEFAULTS.recapHour;
    if (clock.weekday !== day || clock.hour < hour || clock.hour >= hour + 2) return "schedule";
  } else if (clock.hour < DEFAULTS.quietStartHour || clock.hour >= DEFAULTS.quietEndHour) {
    return "quiet_hours";
  }

  const cap = {
    max: ov.maxPerWindow ?? def.cap?.max ?? null,
    days: ov.windowDays ?? def.cap?.days ?? null,
  };
  if (cap.max !== null && cap.days !== null) {
    const n = i.history.filter((h) => h.kind === def.key && nowMs - h.at.getTime() < cap.days! * DAY).length;
    if (n >= cap.max) return "kind_cap";
  }

  if (def.budgeted) {
    const budgeted = i.history.filter((h) => kindDef(h.kind)?.budgeted);
    const b = budgetFor(i.prefs.cadence, i.weeklyBudget ?? DEFAULTS.weeklyBudget);
    if (budgeted.filter((h) => nowMs - h.at.getTime() < b.days * DAY).length >= b.max) return "budget";
    const gapHours = ov.minGapHours ?? i.minGapHours ?? DEFAULTS.minGapHours;
    // The weekly recap goes at its own time, so a recent heads-up does not cost a student their recap.
    if (def.key !== "weekly_recap" && budgeted.some((h) => nowMs - h.at.getTime() < gapHours * HOUR)) return "min_gap";
  }
  return null;
}

/** Decides which candidate (at most one) to send now, and why each of the others is held back. */
export function decide(input: PolicyInput): PolicyResult {
  const decisions: Decision[] = [];
  const eligible: { c: Candidate; def: KindDef }[] = [];
  for (const c of input.candidates) {
    const def = kindDef(c.kind);
    if (!def) {
      decisions.push({ candidate: c, outcome: "skip", reason: "unknown_kind" });
      continue;
    }
    const reason = blocked(def, c, input);
    if (reason) decisions.push({ candidate: c, outcome: "skip", reason });
    else eligible.push({ c, def });
  }
  eligible.sort((a, b) => a.def.priority - b.def.priority);
  const [first, ...rest] = eligible;
  for (const e of rest) decisions.push({ candidate: e.c, outcome: "skip", reason: "outranked" });
  if (first) decisions.push({ candidate: first.c, outcome: "send" });
  return { send: first?.c ?? null, decisions };
}
