/**
 * The site's own health log: what happened (an email, a sync, a sign-in, an AI call, an error) and whether it
 * worked. Only outcomes, never who, what was said or where from. No Next imports, so tests run it on an in-memory
 * database. Writing never throws: a failed log line must not break the action that made it.
 */

import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { HEALTH_KINDS, healthEvents } from "@/shared/db/schema";

export type HealthKind = (typeof HEALTH_KINDS)[number];

const DAY = 24 * 60 * 60 * 1000;
/** Health lines older than this are deleted. */
export const HEALTH_KEEP_DAYS = 30;
const MAX_DETAIL = 160;

export function logHealth(
  db: Db,
  e: { kind: HealthKind; ok: boolean; source: string; detail?: string | null },
  now: Date = new Date(),
): void {
  try {
    db.insert(healthEvents)
      .values({
        kind: e.kind,
        ok: e.ok,
        source: e.source.slice(0, 60),
        detail: e.ok || !e.detail ? null : e.detail.slice(0, MAX_DETAIL),
        createdAt: now,
      })
      .run();
  } catch {
    // Logging is best-effort.
  }
}

/** Deletes lines older than HEALTH_KEEP_DAYS. Cheap; called when the Admin page loads. */
export function pruneHealth(db: Db, now: Date = new Date()): number {
  try {
    const cutoff = new Date(now.getTime() - HEALTH_KEEP_DAYS * DAY);
    return db.delete(healthEvents).where(lt(healthEvents.createdAt, cutoff)).run().changes;
  } catch {
    return 0;
  }
}

export interface KindSummary {
  kind: HealthKind;
  /** The last 24 hours. */
  ok24: number;
  failed24: number;
  /** The last 7 days. */
  ok7: number;
  failed7: number;
  /** The newest failure, if any in the last 7 days. */
  lastFailure: { source: string; detail: string | null; at: Date } | null;
}

export function healthSummary(db: Db, now: Date = new Date()): KindSummary[] {
  const since7 = new Date(now.getTime() - 7 * DAY);
  const since1 = now.getTime() - DAY;
  const rows = db
    .select({
      kind: healthEvents.kind,
      ok: healthEvents.ok,
      recent: sql<number>`${healthEvents.createdAt} >= ${since1}`,
      n: sql<number>`count(*)`,
    })
    .from(healthEvents)
    .where(gte(healthEvents.createdAt, since7))
    .groupBy(healthEvents.kind, healthEvents.ok, sql`${healthEvents.createdAt} >= ${since1}`)
    .all();
  return HEALTH_KINDS.map((kind) => {
    const mine = rows.filter((r) => r.kind === kind);
    const sum = (ok: boolean, onlyRecent: boolean) =>
      mine.filter((r) => r.ok === ok && (!onlyRecent || r.recent)).reduce((n, r) => n + r.n, 0);
    const last = db
      .select()
      .from(healthEvents)
      .where(and(eq(healthEvents.kind, kind), eq(healthEvents.ok, false), gte(healthEvents.createdAt, since7)))
      .orderBy(desc(healthEvents.createdAt))
      .limit(1)
      .get();
    return {
      kind,
      ok24: sum(true, true),
      failed24: sum(false, true),
      ok7: sum(true, false),
      failed7: sum(false, false),
      lastFailure: last ? { source: last.source, detail: last.detail, at: last.createdAt } : null,
    };
  });
}

/** The newest failures across everything, for the "what went wrong" list. */
export function recentFailures(db: Db, limit = 15) {
  return db
    .select()
    .from(healthEvents)
    .where(eq(healthEvents.ok, false))
    .orderBy(desc(healthEvents.createdAt))
    .limit(limit)
    .all();
}

/** How many log lines with this source were written in the last `days` days (e.g. Advisor searches that found nothing). */
export function countBySource(db: Db, source: string, days: number, now: Date = new Date()): number {
  const row = db
    .select({ n: sql<number>`count(*)` })
    .from(healthEvents)
    .where(and(eq(healthEvents.source, source), gte(healthEvents.createdAt, new Date(now.getTime() - days * DAY))))
    .get();
  return row?.n ?? 0;
}
