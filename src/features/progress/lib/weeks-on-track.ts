/**
 * "Weeks on track": how many finished weeks in a row everything that was due got handed in. One calm number, no
 * penalty for a break. Pure: weeks run Monday to Sunday in the student's time zone (the caller passes the zone).
 *
 * - A week counts when it had something due, every such item is submitted or graded, and none is marked missing.
 * - A week with nothing due (or only work not marked either way) is skipped: it neither adds nor breaks the run.
 * - Excused work and extra credit are ignored.
 * - The current week counts only once it has ended.
 */

import { addDays, startOfWeek, ymdInTz } from "@/shared/lib/dates";

export interface DueItem {
  dueAt: Date | null;
  status: "upcoming" | "submitted" | "graded" | "missing" | "excused" | null;
  isExtraCredit?: boolean;
  /** A score on an item counts as handed in even if its status was never updated. */
  score?: number | null;
}

/** How far back to look. */
const MAX_WEEKS = 52;

export function weeksOnTrack(items: readonly DueItem[], now: Date, timeZone: string): number {
  const thisWeek = startOfWeek(ymdInTz(now, timeZone));
  const weeks = new Map<string, { done: number; missing: number }>();
  for (const it of items) {
    if (!it.dueAt || it.isExtraCredit || it.status === "excused") continue;
    const week = startOfWeek(ymdInTz(it.dueAt, timeZone));
    if (week >= thisWeek) continue; // not finished yet
    const w = weeks.get(week) ?? { done: 0, missing: 0 };
    if (it.status === "missing") w.missing++;
    else if (it.status === "submitted" || it.status === "graded" || (it.score ?? null) !== null) w.done++;
    weeks.set(week, w);
  }
  let run = 0;
  for (let i = 1; i <= MAX_WEEKS; i++) {
    const w = weeks.get(addDays(thisWeek, -7 * i));
    if (!w || (w.done === 0 && w.missing === 0)) continue;
    if (w.missing > 0) break;
    run++;
  }
  return run;
}
