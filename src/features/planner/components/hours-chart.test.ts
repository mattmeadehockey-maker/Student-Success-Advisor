import { describe, expect, it } from "vitest";
import { barScale, segmentPercent } from "./hours-chart";

describe("barScale", () => {
  it("fits the tallest bar", () => {
    const { max } = barScale([2, 6, 4], 3);
    expect(max).toBeCloseTo(6.6);
  });
  it("fits the cap when every day is lighter", () => {
    const { max, capPercent } = barScale([0, 1], 3);
    expect(max).toBeCloseTo(3.3);
    expect(capPercent).toBeCloseTo(90.9, 1);
  });
  it("never divides by zero", () => {
    expect(segmentPercent(2, 0)).toBe(0);
    expect(barScale([], 0).max).toBeGreaterThan(0);
  });
});
