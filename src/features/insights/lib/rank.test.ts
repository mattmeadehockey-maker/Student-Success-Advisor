import { describe, expect, it } from "vitest";
import { rankInsights, scoreInsight, strengthOfGap } from "./rank";

const base = { sample: 40, strength: 0.5, kind: "action" as const };

describe("strengthOfGap", () => {
  it("ignores the sign, caps at 1 and treats missing as 0", () => {
    expect(strengthOfGap(-5)).toBe(0.5);
    expect(strengthOfGap(25)).toBe(1);
    expect(strengthOfGap(null)).toBe(0);
    expect(strengthOfGap(Number.NaN)).toBe(0);
  });
});

describe("scoreInsight", () => {
  it("is null below the data threshold", () => {
    expect(scoreInsight({ id: "a", ...base, sample: 3 })).toBeNull();
  });
  it("counts thin data for less than strong data", () => {
    const thin = scoreInsight({ id: "a", ...base, sample: 6 })!;
    const strong = scoreInsight({ id: "a", ...base, sample: 100 })!;
    expect(strong).toBeGreaterThan(thin);
  });
  it("counts an action above context at the same strength", () => {
    expect(scoreInsight({ id: "a", ...base })!).toBeGreaterThan(scoreInsight({ id: "a", ...base, kind: "context" })!);
  });
});

describe("rankInsights", () => {
  it("puts the strongest first and leaves out empty and thin ones", () => {
    const out = rankInsights([
      { id: "small", ...base, strength: 0.2 },
      { id: "big", ...base, strength: 0.9 },
      { id: "thin", ...base, sample: 2, strength: 1 },
      { id: "none", ...base, strength: 0 },
    ]);
    expect(out.map((r) => r.id)).toEqual(["big", "small"]);
  });
  it("keeps the given order for equal scores", () => {
    const out = rankInsights([
      { id: "first", ...base },
      { id: "second", ...base },
    ]);
    expect(out.map((r) => r.id)).toEqual(["first", "second"]);
  });
});
