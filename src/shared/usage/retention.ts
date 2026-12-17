/**
 * Retention by sign-up week for the Admin scoreboard: for everyone who signed up in a week, the share who used a
 * counted feature in that week (week 0), the next (week 1), and so on up to week 8. Counts only; nobody is named.
 * Admins are left out, and demo visitors never have an account. Weeks run Monday to Sunday in UTC, the same day
 * boundary the usage counts use. No Next imports, so tests run it on an in-memory database.
 */

import { eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, usageEvents } from "@/shared/db/schema";
import { addDays, daysBetween, startOfWeek } from "@/shared/lib/dates";
import { usageDay } from "./usage";

export const RETENTION_WEEKS = 8;
const MAX_COHORTS = 12;
/** A cohort smaller than this shows no percentages: one student would read as 0% or 100%. */
export const MIN_COHORT = 3;

export interface CohortRow {
  /** Monday of the sign-up week, "YYYY-MM-DD". */
  week: string;
  size: number;
  /** Share active in week 0 to RETENTION_WEEKS (0 to 100), or null: not reached yet, or the cohort is too small. */
  cells: (number | null)[];
  /** Students who used a feature in week 0..N; the raw counts behind `cells`, null where the week has not come yet. */
  active: (number | null)[];
}

export interface Retention {
  rows: CohortRow[];
  /** Cohorts that were left out of the percentages because they are small. */
  hiddenSmall: number;
}

export function retentionByWeek(db: Db, now: Date = new Date()): Retention {
  const people = db
    .select({ studentId: sql<string>`${accounts.studentId}`, createdAt: accounts.createdAt })
    .from(accounts)
    .where(eq(accounts.isOwner, false))
    .all();
  if (people.length === 0) return { rows: [], hiddenSmall: 0 };

  const joined = new Map(people.map((p) => [p.studentId, startOfWeek(usageDay(p.createdAt))]));
  const days = new Map<string, Set<string>>();
  for (const u of db
    .select({ id: usageEvents.studentId, day: usageEvents.day })
    .from(usageEvents)
    .where(
      inArray(
        usageEvents.studentId,
        people.map((p) => p.studentId),
      ),
    )
    .all()) {
    (days.get(u.id) ?? days.set(u.id, new Set()).get(u.id)!).add(u.day);
  }

  const thisWeek = startOfWeek(usageDay(now));
  const byWeek = new Map<string, string[]>();
  for (const [id, week] of joined) (byWeek.get(week) ?? byWeek.set(week, []).get(week)!).push(id);

  let hiddenSmall = 0;
  const rows = [...byWeek.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, MAX_COHORTS)
    .map(([week, ids]): CohortRow => {
      const small = ids.length < MIN_COHORT;
      if (small) hiddenSmall++;
      const active: (number | null)[] = [];
      const cells: (number | null)[] = [];
      for (let k = 0; k <= RETENTION_WEEKS; k++) {
        const start = addDays(week, 7 * k);
        if (daysBetween(start, thisWeek) < 0) {
          // That week has not started yet.
          active.push(null);
          cells.push(null);
          continue;
        }
        const n = ids.filter((id) => {
          for (let d = 0; d < 7; d++) if (days.get(id)?.has(addDays(start, d))) return true;
          return false;
        }).length;
        active.push(n);
        cells.push(small ? null : Math.round((n / ids.length) * 100));
      }
      return { week, size: ids.length, cells, active };
    })
    .reverse();
  return { rows, hiddenSmall };
}
