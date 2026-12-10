/** The daily habit for the Advisor page: the student's own patterns plus the built-in bank, minus what they saved. */

import "server-only";
import { db } from "@/shared/db/client";
import type { StatisticsContext } from "@/shared/data/statistics";
import { byKindFor, crunchFor, monthsFor, timingFor } from "@/shared/data/cached-stats";
import { listSavedHabits } from "@/features/journal/lib/journal";
import { HABIT_BANK, type Habit } from "../lib/habit-bank";
import { personalHabits } from "../lib/personal-habits";
import { pickHabit } from "../lib/pick-habit";

/** The student's personal habits for the semester in view (cached analyses, so cheap). */
export function personalHabitsFor(ctx: StatisticsContext): Habit[] {
  return personalHabits({
    timing: timingFor(ctx),
    crunch: crunchFor(ctx),
    kinds: byKindFor(ctx),
    months: monthsFor(ctx),
  });
}

/**
 * Up to three habits to suggest on Journal → Habits: the ones read from the student's own scores first, then the
 * general study habits, never one already saved.
 */
export function suggestedHabits(studentId: string, ctx: StatisticsContext, count = 3): Habit[] {
  const saved = new Set(listSavedHabits(db, studentId).map((h) => h.habitId));
  return [...personalHabitsFor(ctx), ...HABIT_BANK].filter((h) => !saved.has(h.id)).slice(0, count);
}

/** This visit's habit, or null once the student has saved every one. */
export function dailyHabit(studentId: string, ctx: StatisticsContext, visit: number): Habit | null {
  const saved = listSavedHabits(db, studentId).map((h) => h.habitId);
  return pickHabit({ personal: personalHabitsFor(ctx), saved }, visit);
}
