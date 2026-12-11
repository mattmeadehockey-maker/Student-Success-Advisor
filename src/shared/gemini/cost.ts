/**
 * The AI cost meter: files each Gemini call's tokens (see the usage observer in client.ts and the scope in
 * usage-scope.ts) and sums them into dollars for the Admin page. Pure over the database, so it is tested on its own.
 */

import { and, gte, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { aiUsage } from "@/shared/db/schema";
import { usageDay } from "@/shared/usage/usage";
import type { GeminiUsage } from "./client";
import { costUsd, priceFor } from "./pricing";
import { AI_FEATURES, type AiFeature, type AiScope } from "./usage-scope";

const SITE = "site";

/** Adds one call's tokens. Never throws: a failed count must not break the answer. */
export function recordAiUsage(db: Db, scope: AiScope, u: GeminiUsage, now: Date = new Date()): void {
  try {
    db.insert(aiUsage)
      .values({
        studentKey: scope.studentId ?? SITE,
        studentId: scope.studentId,
        day: usageDay(now),
        feature: scope.feature,
        model: u.model,
        calls: 1,
        promptTokens: u.promptTokens,
        outputTokens: u.outputTokens,
        thinkingTokens: u.thinkingTokens,
      })
      .onConflictDoUpdate({
        target: [aiUsage.studentKey, aiUsage.day, aiUsage.feature, aiUsage.model],
        set: {
          calls: sql`${aiUsage.calls} + 1`,
          promptTokens: sql`${aiUsage.promptTokens} + ${u.promptTokens}`,
          outputTokens: sql`${aiUsage.outputTokens} + ${u.outputTokens}`,
          thinkingTokens: sql`${aiUsage.thinkingTokens} + ${u.thinkingTokens}`,
        },
      })
      .run();
  } catch {
    // Metering is best-effort.
  }
}

export interface FeatureCost {
  feature: AiFeature;
  calls: number;
  usd: number;
}

export interface AiCostSummary {
  /** First day counted ("YYYY-MM-DD"). */
  since: string;
  days: number;
  totalUsd: number;
  calls: number;
  byFeature: FeatureCost[];
  byModel: { model: string; calls: number; usd: number; priced: boolean }[];
  /** Spend per day, oldest first, every day present (0 when nothing ran). */
  daily: { day: string; usd: number }[];
  /** Students who used any AI in the window, and the average spend for each of them. */
  activeStudents: number;
  usdPerActiveStudent: number;
  /** The dearest single students, highest first (ids only; the Admin page adds names). */
  topStudents: { studentId: string; usd: number; calls: number }[];
  /** The daily average since metering began (or the window's start) times 30. */
  projectedMonthUsd: number;
  /** Average dollars per Advisor question (the answer plus its tool pass and search rewrite). */
  usdPerQuestion: number | null;
}

const DAY_MS = 24 * 60 * 60_000;

/** Days from the first metered day in the window to today, so a meter only a week old isn't averaged over 30. */
function spanDays(rows: readonly { day: string }[], now: Date, days: number): number {
  if (rows.length === 0) return days;
  const first = rows.reduce((m, r) => (r.day < m ? r.day : m), rows[0].day);
  const span = Math.round((Date.parse(`${usageDay(now)}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS) + 1;
  return Math.min(days, Math.max(1, span));
}

/** Spend over the last `days` days (today included). */
export function aiCostSummary(db: Db, now: Date = new Date(), days = 30): AiCostSummary {
  const since = usageDay(new Date(now.getTime() - (days - 1) * DAY_MS));
  const rows = db
    .select()
    .from(aiUsage)
    .where(and(gte(aiUsage.day, since)))
    .all();

  const feature = new Map<AiFeature, FeatureCost>();
  const model = new Map<string, { model: string; calls: number; usd: number; priced: boolean }>();
  const daily = new Map<string, number>();
  const student = new Map<string, { studentId: string; usd: number; calls: number }>();
  let totalUsd = 0;
  let calls = 0;
  for (const r of rows) {
    const usd = costUsd(r.model, r.day, r);
    totalUsd += usd;
    calls += r.calls;
    const f = (AI_FEATURES as readonly string[]).includes(r.feature) ? (r.feature as AiFeature) : "other";
    const fc = feature.get(f) ?? { feature: f, calls: 0, usd: 0 };
    fc.calls += r.calls;
    fc.usd += usd;
    feature.set(f, fc);
    const mc = model.get(r.model) ?? { model: r.model, calls: 0, usd: 0, priced: priceFor(r.model, r.day).known };
    mc.calls += r.calls;
    mc.usd += usd;
    model.set(r.model, mc);
    daily.set(r.day, (daily.get(r.day) ?? 0) + usd);
    if (r.studentId) {
      const sc = student.get(r.studentId) ?? { studentId: r.studentId, usd: 0, calls: 0 };
      sc.usd += usd;
      sc.calls += r.calls;
      student.set(r.studentId, sc);
    }
  }

  const chat = feature.get("chat");
  const questionUsd = (["chat", "chat-tools", "chat-rewrite"] as const).reduce(
    (n, f) => n + (feature.get(f)?.usd ?? 0),
    0,
  );
  const dayList: { day: string; usd: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = usageDay(new Date(now.getTime() - i * DAY_MS));
    dayList.push({ day, usd: daily.get(day) ?? 0 });
  }
  const byUsd = <T extends { usd: number }>(a: T, b: T) => b.usd - a.usd;
  return {
    since,
    days,
    totalUsd,
    calls,
    byFeature: [...feature.values()].sort(byUsd),
    byModel: [...model.values()].sort(byUsd),
    daily: dayList,
    activeStudents: student.size,
    usdPerActiveStudent: student.size ? [...student.values()].reduce((n, s) => n + s.usd, 0) / student.size : 0,
    topStudents: [...student.values()].sort(byUsd).slice(0, 5),
    projectedMonthUsd: (totalUsd / spanDays(rows, now, days)) * 30,
    usdPerQuestion: chat && chat.calls > 0 ? questionUsd / chat.calls : null,
  };
}
