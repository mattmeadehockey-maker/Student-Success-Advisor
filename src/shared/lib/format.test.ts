import { describe, expect, it } from "vitest";
import { ceilHundredth, formatPercent } from "./format";

describe("grade percents show to the hundredth", () => {
  it("never rounds 98.45 up to 98.5", () => {
    expect(formatPercent(98.45)).toBe("98.45%");
    expect(formatPercent(98.449)).toBe("98.45%");
    expect(formatPercent(98.444)).toBe("98.44%");
  });
  it("always shows two decimals, even for whole numbers", () => {
    expect(formatPercent(90)).toBe("90.00%");
    expect(formatPercent(100)).toBe("100.00%");
    expect(formatPercent(0)).toBe("0.00%");
  });
  it("shows a dash when there is no grade", () => {
    expect(formatPercent(null)).toBe("—");
    expect(formatPercent(undefined)).toBe("—");
    expect(formatPercent(Number.NaN)).toBe("—");
  });
});

describe("the score a student still needs rounds up, never short", () => {
  it("rounds up to the hundredth", () => {
    expect(ceilHundredth(88.701)).toBe(88.71);
    expect(ceilHundredth(88.7)).toBe(88.7);
    expect(ceilHundredth(93)).toBe(93);
    expect(ceilHundredth(92.991)).toBe(93);
  });
});
