/**
 * The Admin scoreboard's numbers: one row per day of site-wide counts (`daily_stats`), rebuilt from the real tables
 * (accounts, usage counts, the health log) so a missed day fixes itself. Days older than the 30-day health log keep the
 * AI and error counts they already had. No names, no content. No Next imports, so tests run it on `:memory:`.
 */

import { and, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, dailyStats, healthEvents, usageEvents } from "@/shared/db/schema";
import { compareWithCanvas, type CanvasCompare } from "./canvas-compare";

const DAY = 86_400_000;
/** Scoreboard days are kept this long (13 months). */
export const DAILY_KEEP_DAYS = 395;
const HEALTH_DAYS = 29;

const ymd = (d: Date) => d.toISOString().slice(0, 10);

export interface DailyRow {
  day: string;
  accounts: number;
  signups: number;
  active: number;
  aiCalls: number;
  aiFailures: number;
  errors: number;
  canvasCompared: number;
  canvasDiffers: number;
}

/** Recomputes every day from the first account (or 13 months back) to today. Cheap: a handful of grouped queries. */
export function rollUp(db: Db, now: Date = new Date()): void {
  const today = ymd(now);
  const earliestAllowed = ymd(new Date(now.getTime() - DAILY_KEEP_DAYS * DAY));
  const created = db
    .select({
      day: sql<string>`strftime('%Y-%m-%d', ${accounts.createdAt} / 1000, 'unixepoch')`,
      n: sql<number>`count(*)`,
    })
    .from(accounts)
    .groupBy(sql`1`)
    .all();
  const first = created.map((c) => c.day).sort()[0];
  if (!first) return;
  const start = first > earliestAllowed ? first : earliestAllowed;
  const signupsBy = new Map(created.map((c) => [c.day, Number(c.n)]));
  const before = created.filter((c) => c.day < start).reduce((a, c) => a + Number(c.n), 0);
  const activeBy = new Map(
    db
      .select({ day: usageEvents.day, n: sql<number>`count(distinct ${usageEvents.studentId})` })
      .from(usageEvents)
      .groupBy(usageEvents.day)
      .all()
      .map((r) => [r.day, Number(r.n)]),
  );
  const healthSince = new Date(now.getTime() - HEALTH_DAYS * DAY);
  const day = sql<string>`strftime('%Y-%m-%d', ${healthEvents.createdAt} / 1000, 'unixepoch')`;
  const healthRows = db
    .select({
      day,
      kind: healthEvents.kind,
      ok: healthEvents.ok,
      n: sql<number>`count(*)`,
    })
    .from(healthEvents)
    .where(
      and(
        gte(healthEvents.createdAt, new Date(`${ymd(healthSince)}T00:00:00Z`)),
        ne(healthEvents.source, "advisor-miss"),
        ne(healthEvents.source, "advisor-unbacked"),
      ),
    )
    .groupBy(sql`1`, healthEvents.kind, healthEvents.ok)
    .all();
  const aiCalls = new Map<string, number>();
  const aiFails = new Map<string, number>();
  const errs = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + Number(n));
  for (const r of healthRows) {
    if (r.kind === "ai") {
      bump(aiCalls, r.day, r.n);
      if (!r.ok) bump(aiFails, r.day, r.n);
    }
    if (r.kind === "error" && !r.ok) bump(errs, r.day, r.n);
  }
  const healthStart = ymd(healthSince);
  const kept = new Map(
    db
      .select()
      .from(dailyStats)
      .all()
      .map((r) => [r.day, r]),
  );
  // Tonight's Canvas comparison; earlier days keep the count they were given then (it can't be rebuilt later).
  let canvasNow: CanvasCompare = { compared: 0, differs: 0 };
  try {
    canvasNow = compareWithCanvas(db, now);
  } catch {
    // Leave today's count at 0 rather than lose the rest of the roll-up.
  }
  let total = before;
  const rows: DailyRow[] = [];
  for (let t = Date.parse(`${start}T00:00:00Z`); ymd(new Date(t)) <= today; t += DAY) {
    const d = ymd(new Date(t));
    const signups = signupsBy.get(d) ?? 0;
    total += signups;
    const old = kept.get(d);
    const live = d >= healthStart;
    rows.push({
      day: d,
      accounts: total,
      signups,
      active: activeBy.get(d) ?? 0,
      aiCalls: live ? (aiCalls.get(d) ?? 0) : (old?.aiCalls ?? 0),
      aiFailures: live ? (aiFails.get(d) ?? 0) : (old?.aiFailures ?? 0),
      errors: live ? (errs.get(d) ?? 0) : (old?.errors ?? 0),
      canvasCompared: d === today ? canvasNow.compared : (old?.canvasCompared ?? 0),
      canvasDiffers: d === today ? canvasNow.differs : (old?.canvasDiffers ?? 0),
    });
  }
  db.transaction((tx) => {
    for (const r of rows) tx.insert(dailyStats).values(r).onConflictDoUpdate({ target: dailyStats.day, set: r }).run();
    tx.delete(dailyStats).where(lt(dailyStats.day, earliestAllowed)).run();
  });
}

/** The most recent day that compared any courses with Canvas, or null when none has. */
export function latestCanvasCompare(db: Db): (CanvasCompare & { day: string }) | null {
  const row = db
    .select()
    .from(dailyStats)
    .where(sql`${dailyStats.canvasCompared} > 0`)
    .orderBy(desc(dailyStats.day))
    .limit(1)
    .get();
  return row ? { day: row.day, compared: row.canvasCompared, differs: row.canvasDiffers } : null;
}

/** The newest `days` rows, oldest first. */
export function listDaily(db: Db, days: number): DailyRow[] {
  return db.select().from(dailyStats).orderBy(desc(dailyStats.day)).limit(days).all().reverse();
}

export interface Scoreboard {
  accounts: number;
  signups7: number;
  signupsPrev7: number;
  active7: number;
  /** Of students who signed up more than 14 days ago, the share who used something in the last 7 days (null = no one that old yet). */
  stillActive: number | null;
  errors7: number;
  aiFailureRate7: number | null;
}

export function scoreboard(db: Db, now: Date = new Date()): Scoreboard {
  const rows = listDaily(db, 14);
  const sum = (rs: DailyRow[], f: (r: DailyRow) => number) => rs.reduce((a, r) => a + f(r), 0);
  const last7 = rows.slice(-7);
  const prev7 = rows.slice(-14, -7);
  const cutoff = new Date(now.getTime() - 14 * DAY);
  const weekAgo = ymd(new Date(now.getTime() - 6 * DAY));
  const old = db
    .select({ n: sql<number>`count(*)` })
    .from(accounts)
    .where(and(lt(accounts.createdAt, cutoff)))
    .get();
  const oldN = Number(old?.n ?? 0);
  let stillActive: number | null = null;
  if (oldN > 0) {
    const r = db
      .select({ n: sql<number>`count(distinct ${usageEvents.studentId})` })
      .from(usageEvents)
      .innerJoin(accounts, eq(accounts.studentId, usageEvents.studentId))
      .where(and(gte(usageEvents.day, weekAgo), lt(accounts.createdAt, cutoff)))
      .get();
    stillActive = Math.round((100 * Number(r?.n ?? 0)) / oldN);
  }
  const calls = sum(last7, (r) => r.aiCalls);
  return {
    accounts: rows.at(-1)?.accounts ?? 0,
    signups7: sum(last7, (r) => r.signups),
    signupsPrev7: sum(prev7, (r) => r.signups),
    active7: db
      .select({ n: sql<number>`count(distinct ${usageEvents.studentId})` })
      .from(usageEvents)
      .where(gte(usageEvents.day, weekAgo))
      .all()
      .map((r) => Number(r.n))[0],
    stillActive,
    errors7: sum(last7, (r) => r.errors),
    aiFailureRate7: calls > 0 ? Math.round((100 * sum(last7, (r) => r.aiFailures)) / calls) : null,
  };
}
