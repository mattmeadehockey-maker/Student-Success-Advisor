/**
 * Which items get broken into sub-tasks, the built-in templates used when
 * Claude isn't available, and clean-up of Claude's suggestions.
 *
 * Steps only say "how many days before the due date" and "how long"; turning
 * that into calendar days is ./schedule.ts.
 */

import { isExamTitle } from "./load";

/** An item is "big" above this many estimated hours… */
export const BIG_ITEM_HOURS = 3;
/** …or at/above this share of the final grade (%). */
export const BIG_ITEM_SHARE = 10;

/** Hour estimates used when an item has none. */
export const DEFAULT_HOURS = { finalExam: 8, exam: 5, writing: 6, bigOther: 4, small: 1 };

/** Bounds applied to every step, whoever suggested it. */
export const STEP_LIMITS = { maxSteps: 5, maxDaysBefore: 14, minMinutes: 15, maxMinutes: 480, titleLength: 80 };

export interface PlanStep {
  /** Stable within an item: "t0"… (template), "c0"… (Claude), "do" (single task). Parts add ".1", ".2"…. */
  key: string;
  title: string;
  daysBefore: number;
  minutes: number;
  /** Parts of this step already done (when it was split earlier); new parts are numbered after them. */
  partsDone?: number;
}

export interface SizedItem {
  title: string;
  estimatedHours: number | null;
  /** 0–100. */
  shareOfFinal: number;
}

const WRITING = /\b(essay|paper|project|report|presentation|proposal|portfolio|thesis)\b/i;
const FINAL = /\bfinal\b/i;

type Kind = "exam" | "writing" | "other";
// Writing first: "Final Research Project" is a project, not an exam.
const kindOf = (title: string): Kind => (WRITING.test(title) ? "writing" : isExamTitle(title) ? "exam" : "other");

const NOT_STUDY_WORK = /\b(participation|attendance)\b/i;

/**
 * Whether an item needs study time at all. Participation/attendance grades
 * and items explicitly estimated at 0 hours aren't planned.
 */
export function isPlannable(item: Pick<SizedItem, "title" | "estimatedHours">): boolean {
  return item.estimatedHours !== 0 && !NOT_STUDY_WORK.test(item.title);
}

/** The item's estimate, or a default by kind and weight. */
export function effectiveHours(item: SizedItem): number {
  if (item.estimatedHours != null && item.estimatedHours > 0) return item.estimatedHours;
  const kind = kindOf(item.title);
  if (kind === "exam") return FINAL.test(item.title) ? DEFAULT_HOURS.finalExam : DEFAULT_HOURS.exam;
  if (kind === "writing") return DEFAULT_HOURS.writing;
  return item.shareOfFinal >= BIG_ITEM_SHARE ? DEFAULT_HOURS.bigOther : DEFAULT_HOURS.small;
}

export function isBigItem(item: SizedItem): boolean {
  return effectiveHours(item) > BIG_ITEM_HOURS || item.shareOfFinal >= BIG_ITEM_SHARE;
}

const roundMinutes = (m: number) =>
  Math.min(STEP_LIMITS.maxMinutes, Math.max(STEP_LIMITS.minMinutes, Math.round(m / 5) * 5));

const TEMPLATES: Record<Kind, { title: string; daysBefore: number; share: number }[]> = {
  exam: [
    { title: "Review notes", daysBefore: 5, share: 0.3 },
    { title: "Practice problems", daysBefore: 3, share: 0.4 },
    { title: "Practice exam", daysBefore: 1, share: 0.3 },
  ],
  writing: [
    { title: "Outline and gather sources", daysBefore: 7, share: 0.2 },
    { title: "Write a draft", daysBefore: 4, share: 0.5 },
    { title: "Revise and finish", daysBefore: 1, share: 0.3 },
  ],
  other: [
    { title: "Get started", daysBefore: 3, share: 0.5 },
    { title: "Finish", daysBefore: 1, share: 0.5 },
  ],
};

/** Steps without Claude: a template for big items, one task for small ones. */
export function templateSteps(item: SizedItem): PlanStep[] {
  const hours = effectiveHours(item);
  if (!isBigItem(item)) return [{ key: "do", title: item.title, daysBefore: 1, minutes: roundMinutes(hours * 60) }];
  return TEMPLATES[kindOf(item.title)].map((s, i) => ({
    key: `t${i}`,
    title: s.title,
    daysBefore: s.daysBefore,
    minutes: roundMinutes(hours * 60 * s.share),
  }));
}

/**
 * Cleans Claude's steps: bounds days and minutes, trims titles, orders them
 * first-to-last, keys them c0…. Returns null if nothing usable is left.
 */
export function normalizeSteps(raw: { title: string; daysBeforeDue: number; minutes: number }[]): PlanStep[] | null {
  const steps = raw
    .map((s) => ({
      title: s.title.replace(/\s+/g, " ").trim().slice(0, STEP_LIMITS.titleLength),
      daysBefore: Math.min(
        STEP_LIMITS.maxDaysBefore,
        Math.max(0, Math.round(Number.isFinite(s.daysBeforeDue) ? s.daysBeforeDue : 1)),
      ),
      minutes: roundMinutes(Number.isFinite(s.minutes) ? s.minutes : 60),
    }))
    .filter((s) => s.title.length > 0)
    .sort((a, b) => b.daysBefore - a.daysBefore)
    .slice(0, STEP_LIMITS.maxSteps);
  if (steps.length === 0) return null;
  return steps.map((s, i) => ({ key: `c${i}`, ...s }));
}
