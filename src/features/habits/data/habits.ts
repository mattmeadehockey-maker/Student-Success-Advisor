/** The daily habit for the Advisor page: the student's own patterns plus the built-in bank, minus what they saved. */

import "server-only";
import { db } from "@/shared/db/client";
import type { StatisticsContext } from "@/shared/data/statistics";
import { byKindFor, crunchFor, monthsFor, timingFor } from "@/shared/data/cached-stats";
import { listSavedHabits } from "@/features/journal/lib/journal";
import type { Habit } from "../lib/habit-bank";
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

/** This visit's habit, or null once the student has saved every one. */
export function dailyHabit(studentId: string, ctx: StatisticsContext, visit: number): Habit | null {
  const saved = listSavedHabits(db, studentId).map((h) => h.habitId);
  return pickHabit({ personal: personalHabitsFor(ctx), saved }, visit);
}
