import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { claimHosted } from "./hosted";
import { aiPrices, checkAiPrices, hostedStats, setAiPrices } from "./hosted-stats";

let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});
const now = new Date("2026-12-10T15:00:00Z");

describe("hostedStats", () => {
  it("totals the month, ranks accounts, fills 30 days and prices the use", () => {
    const a = db.insert(students).values({ name: "A" }).returning().get().id;
    const b = db.insert(students).values({ name: "B" }).returning().get().id;
    for (let i = 0; i < 3; i++) claimHosted(db, a, "chat", now);
    claimHosted(db, b, "doc", now);
    claimHosted(db, a, "chat", new Date("2026-11-20T15:00:00Z")); // last month: not counted
    const s = hostedStats(db, { chat: 0.01, doc: 0.1 }, now);
    expect(s).toMatchObject({ month: "2026-12", chat: 3, docs: 1, used: 4 });
    expect(s.estimatedDollars).toBeCloseTo(0.13);
    expect(s.top[0]).toMatchObject({ chat: 3, docs: 0 });
    expect(s.daily).toHaveLength(30);
    expect(s.daily[29]).toMatchObject({ day: "2026-12-10", chat: 3, docs: 1 });
  });

  it("keeps prices, with defaults and checks", () => {
    expect(aiPrices(db)).toEqual({ chat: 0.01, doc: 0.05 });
    setAiPrices(db, { chat: 0.02, doc: 0.2 });
    expect(aiPrices(db)).toEqual({ chat: 0.02, doc: 0.2 });
    expect(checkAiPrices("0.03", "$0.1")).toEqual({ ok: true, prices: { chat: 0.03, doc: 0.1 } });
    expect(checkAiPrices("abc", "1").ok).toBe(false);
  });
});
