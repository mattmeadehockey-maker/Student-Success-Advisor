/**
 * The daily habit on the Advisor page. Pure: personal and general habits take turns, habits the student already saved
 * are skipped, and the visit counter walks the list so nothing repeats until every habit has shown.
 */

import { pickForVisit } from "@/features/chat/lib/visit";
import { HABIT_BANK, type Habit } from "./habit-bank";

export interface HabitChoice {
  personal: readonly Habit[];
  general?: readonly Habit[];
  /** Ids of habits already saved to the journal. */
  saved: Iterable<string>;
}

/** Personal and general habits, alternating while personal ones last, without the saved ones. */
export function habitRotation({ personal, general = HABIT_BANK, saved }: HabitChoice): Habit[] {
  const skip = new Set(saved);
  const out: Habit[] = [];
  for (let i = 0; i < Math.max(personal.length, general.length); i++) {
    if (personal[i]) out.push(personal[i]);
    if (general[i]) out.push(general[i]);
  }
  return out.filter((h) => !skip.has(h.id));
}

/** This visit's habit, or null once every habit is saved. */
export function pickHabit(choice: HabitChoice, visit: number): Habit | null {
  return pickForVisit(habitRotation(choice), visit);
}
