/** What an institution's AI use looks like, for its Administrator (restructure plan 7.14). No Next imports. */

import { and, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students, usageEvents } from "@/shared/db/schema";

/** Rough price per request, shown only as an estimate: the real bill is in the institution's Google account. */
export const ESTIMATED_COST_PER_REQUEST = 0.004;

export interface MonthUsage {
  /** First day of the month, "YYYY-MM". */
  month: string;
  requests: number;
  students: number;
}

const monthStart = (m: string) => `${m}-01`;

export function usageByMonth(db: Db, institutionId: string, months: number, now: Date = new Date()): MonthUsage[] {
  const out: MonthUsage[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    const m = d.toISOString().slice(0, 7);
    const row = db
      .select({
        requests: sql<number>`coalesce(sum(${usageEvents.count}), 0)`,
        students: sql<number>`count(distinct ${usageEvents.studentId})`,
      })
      .from(usageEvents)
      .innerJoin(students, eq(students.id, usageEvents.studentId))
      .where(
        and(
          eq(students.institutionId, institutionId),
          eq(usageEvents.feature, "school-ai"),
          gte(usageEvents.day, monthStart(m)),
          lt(usageEvents.day, next.toISOString().slice(0, 10)),
        ),
      )
      .get();
    out.push({ month: m, requests: row?.requests ?? 0, students: row?.students ?? 0 });
  }
  return out;
}

export const estimatedCost = (requests: number) => Math.round(requests * ESTIMATED_COST_PER_REQUEST * 100) / 100;
