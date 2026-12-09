/**
 * Which campus channels sign-ups came through, for the Admin scoreboard: how many accounts carry each ref code, in the
 * last 7 days, the last 30 days and ever. Counts only; nobody is named. No Next imports, so tests run it on `:memory:`.
 */

import { and, gte, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";

const DAY = 86_400_000;

export interface SourceRow {
  ref: string;
  last7: number;
  last30: number;
  total: number;
}

export interface SignUpSources {
  rows: SourceRow[];
  /** Accounts that arrived with no code (a direct link, search, a friend). */
  withoutCode: number;
}

export function signUpSources(db: Db, now: Date = new Date()): SignUpSources {
  const since = (days: number) => gte(accounts.createdAt, new Date(now.getTime() - days * DAY));
  const count = (extra?: ReturnType<typeof gte>) =>
    sql<number>`sum(case when ${extra ? sql`${extra}` : sql`1`} then 1 else 0 end)`;
  const rows = db
    .select({
      ref: accounts.signupRef,
      last7: count(since(7)),
      last30: count(since(30)),
      total: sql<number>`count(*)`,
    })
    .from(accounts)
    .where(isNotNull(accounts.signupRef))
    .groupBy(accounts.signupRef)
    .all()
    .map((r) => ({ ref: r.ref!, last7: Number(r.last7), last30: Number(r.last30), total: Number(r.total) }))
    .sort((a, b) => b.last30 - a.last30 || b.total - a.total || a.ref.localeCompare(b.ref));
  const none = db
    .select({ n: sql<number>`count(*)` })
    .from(accounts)
    .where(and(sql`${accounts.signupRef} is null`))
    .get();
  return { rows, withoutCode: Number(none?.n ?? 0) };
}
