import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { aiUsage } from "@/shared/db/schema";
import { readUsage } from "./client";
import { aiCostSummary, recordAiUsage } from "./cost";
import { costUsd, priceFor } from "./pricing";

vi.mock("server-only", () => ({}));

const NOW = new Date("2026-12-10T15:00:00Z");

function setup() {
  const db = openDb(":memory:");
  const r = createAccount(db, { username: "ann", email: "ann@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  return { db, ann: r.studentId };
}

describe("pricing", () => {
  it("knows the Flash price step on 1 January 2027 and errs high for unknown models", () => {
    expect(priceFor("gemini-3.6-flash", "2026-12-31").input).toBe(0.75);
    expect(priceFor("gemini-3.6-flash", "2027-01-01").input).toBe(1.5);
    expect(priceFor("mystery-model", "2026-12-10")).toMatchObject({ known: false, output: 7.5 });
    // 1M prompt + 1M output (thinking counts as output) on 3.6 Flash in December.
    expect(
      costUsd("gemini-3.6-flash", "2026-12-10", { promptTokens: 1e6, outputTokens: 5e5, thinkingTokens: 5e5 }),
    ).toBe(4.5);
  });
});

describe("readUsage", () => {
  it("reads Google's token counts, and nothing when there are none", () => {
    expect(
      readUsage("m", { usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 2 } }),
    ).toEqual({ model: "m", promptTokens: 10, outputTokens: 5, thinkingTokens: 2 });
    expect(readUsage("m", {})).toBeNull();
  });
});

describe("the cost meter", () => {
  it("adds calls up per student, day, feature and model", () => {
    const { db, ann } = setup();
    const u = { model: "gemini-3.6-flash", promptTokens: 1000, outputTokens: 200, thinkingTokens: 0 };
    recordAiUsage(db, { studentId: ann, feature: "chat" }, u, NOW);
    recordAiUsage(db, { studentId: ann, feature: "chat" }, u, NOW);
    recordAiUsage(db, { studentId: null, feature: "library" }, u, NOW);
    const rows = db.select().from(aiUsage).all();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.feature === "chat")).toMatchObject({ calls: 2, promptTokens: 2000, outputTokens: 400 });
    expect(rows.find((r) => r.feature === "library")).toMatchObject({ studentKey: "site", studentId: null });
  });

  it("sums dollars by feature, model and student, with a cost per question", () => {
    const { db, ann } = setup();
    const flash = { model: "gemini-3.6-flash", promptTokens: 10_000, outputTokens: 1_000, thinkingTokens: 0 };
    recordAiUsage(db, { studentId: ann, feature: "chat" }, flash, NOW);
    recordAiUsage(db, { studentId: ann, feature: "chat-tools" }, { ...flash, outputTokens: 0 }, NOW);
    recordAiUsage(
      db,
      { studentId: ann, feature: "embed" },
      { model: "gemini-embedding-001", promptTokens: 100_000, outputTokens: 0, thinkingTokens: 0 },
      new Date(NOW.getTime() - 3 * 86_400_000),
    );
    const s = aiCostSummary(db, NOW, 30);
    // chat: 10k*0.75 + 1k*3.75 = 0.01125; tools: 0.0075; embed: 100k*0.15 = 0.015
    expect(s.totalUsd).toBeCloseTo(0.03375, 6);
    expect(s.usdPerQuestion).toBeCloseTo(0.01875, 6);
    expect(s.byFeature[0].feature).toBe("embed");
    expect(s.activeStudents).toBe(1);
    expect(s.daily).toHaveLength(30);
    expect(s.daily.at(-1)?.usd).toBeCloseTo(0.01875, 6);
    // Metered for 4 days (3 days ago to today): the month is the daily average times 30.
    expect(s.projectedMonthUsd).toBeCloseTo((0.03375 / 4) * 30, 6);
  });

  it("leaves out days before the window", () => {
    const { db, ann } = setup();
    recordAiUsage(
      db,
      { studentId: ann, feature: "chat" },
      { model: "gemini-3.6-flash", promptTokens: 1e6, outputTokens: 0, thinkingTokens: 0 },
      new Date(NOW.getTime() - 40 * 86_400_000),
    );
    expect(aiCostSummary(db, NOW, 30).calls).toBe(0);
  });
});
