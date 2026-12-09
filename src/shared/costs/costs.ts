/**
 * What the site costs to run, entered by hand from the Fly, Resend and domain bills, summed by month. No Next imports,
 * so tests run it on `:memory:`.
 */

import { desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { costEntries } from "@/shared/db/schema";

export const COST_LABELS = ["Fly (server)", "Resend (email)", "Domain name", "Other"] as const;

export type CostResult = { ok: true } | { ok: false; message: string };

/** "12.50" or "$12.5" to cents; null if it isn't a sensible amount. */
export function parseDollars(raw: string): number | null {
  const m = /^\$?\s*(\d{1,6})(?:\.(\d{1,2}))?$/.exec(raw.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
}

export function addCost(db: Db, input: { month: string; label: string; amount: string }): CostResult {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) return { ok: false, message: "Pick a month." };
  const label = input.label.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!label) return { ok: false, message: "Say what the bill was for." };
  const cents = parseDollars(input.amount);
  if (cents === null) return { ok: false, message: "Type an amount like 12.50." };
  db.insert(costEntries).values({ month: input.month, label, cents }).run();
  return { ok: true };
}

export function removeCost(db: Db, id: string): void {
  db.delete(costEntries).where(eq(costEntries.id, id)).run();
}

export interface MonthCosts {
  month: string;
  totalCents: number;
  entries: { id: string; label: string; cents: number }[];
}

/** Months newest first, each with its bills and total. */
export function monthlyCosts(db: Db, limitMonths = 12): MonthCosts[] {
  const rows = db.select().from(costEntries).orderBy(desc(costEntries.month), desc(costEntries.createdAt)).all();
  const months = new Map<string, MonthCosts>();
  for (const r of rows) {
    const m = months.get(r.month) ?? { month: r.month, totalCents: 0, entries: [] };
    m.totalCents += r.cents;
    m.entries.push({ id: r.id, label: r.label, cents: r.cents });
    months.set(r.month, m);
  }
  return [...months.values()].slice(0, limitMonths);
}

export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
