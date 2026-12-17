/**
 * What the included AI (hosted.ts) is costing, for the Admin Costs page: this month against the cap, an estimated
 * dollar figure from per-use prices the admin sets, the heaviest accounts and a daily chart. No Next imports.
 */

import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, siteSettings, usageEvents } from "@/shared/db/schema";
import { usageDay } from "@/shared/usage/usage";

const FEATURES = ["hosted-chat", "hosted-doc"] as const;
const PRICE_KEY = "ai_prices";
export const DEFAULT_AI_PRICES = { chat: 0.01, doc: 0.05 } as const;

export interface AiPrices {
  /** Dollars per chat message. */
  chat: number;
  /** Dollars per syllabus or transcript reading. */
  doc: number;
}

export function aiPrices(db: Db): AiPrices {
  const raw = db.select({ v: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, PRICE_KEY)).get()?.v;
  try {
    const p = raw ? (JSON.parse(raw) as Partial<AiPrices>) : {};
    return {
      chat: Number.isFinite(p.chat) && p.chat! >= 0 ? p.chat! : DEFAULT_AI_PRICES.chat,
      doc: Number.isFinite(p.doc) && p.doc! >= 0 ? p.doc! : DEFAULT_AI_PRICES.doc,
    };
  } catch {
    return { ...DEFAULT_AI_PRICES };
  }
}

/** Parses "0.01" style dollar amounts (0 to 5). */
export function checkAiPrices(
  chat: string,
  doc: string,
): { ok: true; prices: AiPrices } | { ok: false; message: string } {
  const one = (s: string) => {
    const n = Number(s.trim().replace(/^\$/, ""));
    return Number.isFinite(n) && n >= 0 && n <= 5 ? n : null;
  };
  const c = one(chat);
  const d = one(doc);
  if (c === null || d === null) return { ok: false, message: "Type each price in dollars, like 0.01." };
  return { ok: true, prices: { chat: c, doc: d } };
}

export function setAiPrices(db: Db, prices: AiPrices): void {
  const value = JSON.stringify(prices);
  db.insert(siteSettings)
    .values({ key: PRICE_KEY, value })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value, updatedAt: new Date() } })
    .run();
}

export interface HostedStats {
  month: string;
  chat: number;
  docs: number;
  /** Total included uses this month. */
  used: number;
  estimatedDollars: number;
  top: { name: string; chat: number; docs: number }[];
  /** The last 30 days, oldest first. */
  daily: { day: string; chat: number; docs: number }[];
}

export function hostedStats(db: Db, prices: AiPrices, now: Date = new Date()): HostedStats {
  const month = usageDay(now).slice(0, 7);
  const monthStart = `${month}-01`;
  const sum = sql<number>`coalesce(sum(${usageEvents.count}), 0)`;
  const monthly = db
    .select({ feature: usageEvents.feature, n: sum })
    .from(usageEvents)
    .where(and(inArray(usageEvents.feature, [...FEATURES]), gte(usageEvents.day, monthStart)))
    .groupBy(usageEvents.feature)
    .all();
  const chat = monthly.find((r) => r.feature === "hosted-chat")?.n ?? 0;
  const docs = monthly.find((r) => r.feature === "hosted-doc")?.n ?? 0;

  const perStudent = db
    .select({ id: usageEvents.studentId, feature: usageEvents.feature, n: sum })
    .from(usageEvents)
    .where(and(inArray(usageEvents.feature, [...FEATURES]), gte(usageEvents.day, monthStart)))
    .groupBy(usageEvents.studentId, usageEvents.feature)
    .all();
  const names = new Map(
    db
      .select({ studentId: sql<string>`${accounts.studentId}`, username: accounts.username })
      .from(accounts)
      .all()
      .map((a) => [a.studentId, a.username]),
  );
  const byStudent = new Map<string, { name: string; chat: number; docs: number }>();
  for (const r of perStudent) {
    const row = byStudent.get(r.id) ?? { name: names.get(r.id) ?? "(removed account)", chat: 0, docs: 0 };
    if (r.feature === "hosted-chat") row.chat += r.n;
    else row.docs += r.n;
    byStudent.set(r.id, row);
  }
  const top = [...byStudent.values()].sort((a, b) => b.chat + b.docs - (a.chat + a.docs)).slice(0, 10);

  const since = usageDay(new Date(now.getTime() - 29 * 24 * 60 * 60_000));
  const rows = db
    .select({ day: usageEvents.day, feature: usageEvents.feature, n: sum })
    .from(usageEvents)
    .where(and(inArray(usageEvents.feature, [...FEATURES]), gte(usageEvents.day, since)))
    .groupBy(usageEvents.day, usageEvents.feature)
    .all();
  const daily = Array.from({ length: 30 }, (_, i) => {
    const day = usageDay(new Date(now.getTime() - (29 - i) * 24 * 60 * 60_000));
    return {
      day,
      chat: rows.find((r) => r.day === day && r.feature === "hosted-chat")?.n ?? 0,
      docs: rows.find((r) => r.day === day && r.feature === "hosted-doc")?.n ?? 0,
    };
  });

  return { month, chat, docs, used: chat + docs, estimatedDollars: chat * prices.chat + docs * prices.doc, top, daily };
}
