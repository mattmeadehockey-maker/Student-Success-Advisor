/**
 * Counts visits to the public pages (landing, sign-up, sign-in) for the Admin scoreboard, without cookies, IP
 * addresses or visitor IDs: one counter per day, page and source. The source is a campus ref code, the name of the
 * site that linked here, or "direct". A tab counts a page once. No Next imports, so tests run it on `:memory:`.
 */

import { count, gte, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, pageVisits } from "@/shared/db/schema";
import { parseRef } from "@/shared/auth/ref-code";
import { usageDay } from "./usage";

/** The pages that are counted. Anything else is ignored. */
export const VISIT_PAGES = ["/welcome", "/babson", "/signup", "/login"] as const;
export type VisitPage = (typeof VISIT_PAGES)[number];

/** Most distinct sources kept per day; more than this are counted together as "site:other" (so junk can't grow the table). */
export const MAX_SOURCES_PER_DAY = 100;
const RETENTION_DAYS = 400;
const BOT =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|curl|wget|python|node-fetch|axios|monitor|uptime|facebookexternalhit/i;

export function looksLikeBot(userAgent: string | null | undefined): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** "ref:finclub", "site:google.com" or "direct". Our own address counts as direct. */
export function visitSource(ref: unknown, referrer: unknown, ownHost: string | null): string {
  const code = typeof ref === "string" ? parseRef(ref) : null;
  if (code) return `ref:${code}`;
  if (typeof referrer === "string" && referrer) {
    try {
      const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
      const own =
        ownHost
          ?.toLowerCase()
          .replace(/^www\./, "")
          .replace(/:\d+$/, "") ?? null;
      if (/^[a-z0-9.-]{1,60}$/.test(host) && host.includes(".") && host !== own) return `site:${host}`;
    } catch {
      /* not a web address: direct */
    }
  }
  return "direct";
}

export function recordVisit(db: Db, input: { page: unknown; source: string }, now: Date = new Date()): boolean {
  const page = VISIT_PAGES.find((p) => p === input.page);
  if (!page) return false;
  const day = usageDay(now);
  let source = input.source;
  if (source !== "direct") {
    const known = db
      .select({ n: sql<number>`count(distinct ${pageVisits.source})` })
      .from(pageVisits)
      .where(sql`${pageVisits.day} = ${day}`)
      .get();
    const seen = db
      .select({ s: pageVisits.source })
      .from(pageVisits)
      .where(sql`${pageVisits.day} = ${day} and ${pageVisits.source} = ${source}`)
      .get();
    if (!seen && Number(known?.n ?? 0) >= MAX_SOURCES_PER_DAY) source = "site:other";
  }
  db.insert(pageVisits)
    .values({ day, page, source })
    .onConflictDoUpdate({
      target: [pageVisits.day, pageVisits.page, pageVisits.source],
      set: { count: sql`${pageVisits.count} + 1` },
    })
    .run();
  if (Math.random() < 0.01)
    db.delete(pageVisits)
      .where(sql`${pageVisits.day} < ${usageDay(new Date(now.getTime() - RETENTION_DAYS * 86_400_000))}`)
      .run();
  return true;
}

export interface PageRow {
  page: VisitPage;
  last7: number;
  last30: number;
}
export interface SourceVisitRow {
  source: string;
  last30: number;
}
export interface VisitSummary {
  pages: PageRow[];
  sources: SourceVisitRow[];
  /** Accounts created in the same windows, to read next to the visits. */
  signups: { last7: number; last30: number };
}

export function visitSummary(db: Db, now: Date = new Date()): VisitSummary {
  const day = (d: number) => usageDay(new Date(now.getTime() - (d - 1) * 86_400_000));
  const rows = db
    .select()
    .from(pageVisits)
    .where(gte(pageVisits.day, day(30)))
    .all();
  const since7 = day(7);
  const pages = VISIT_PAGES.map((page) => {
    const mine = rows.filter((r) => r.page === page);
    return {
      page,
      last7: mine.filter((r) => r.day >= since7).reduce((s, r) => s + r.count, 0),
      last30: mine.reduce((s, r) => s + r.count, 0),
    };
  });
  const bySource = new Map<string, number>();
  for (const r of rows.filter((r) => r.page === "/welcome" || r.page === "/babson" || r.page === "/signup"))
    bySource.set(r.source, (bySource.get(r.source) ?? 0) + r.count);
  const sources = [...bySource.entries()]
    .map(([source, last30]) => ({ source, last30 }))
    .sort((a, b) => b.last30 - a.last30 || (a.source < b.source ? -1 : 1))
    .slice(0, 12);
  const created = (d: number) =>
    db
      .select({ n: count() })
      .from(accounts)
      .where(gte(accounts.createdAt, new Date(now.getTime() - d * 86_400_000)))
      .get()?.n ?? 0;
  return { pages, sources, signups: { last7: created(7), last30: created(30) } };
}
