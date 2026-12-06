import { describe, expect, it } from "vitest";
import { mean, median, stdev } from "./numbers";

describe("mean, median and stdev", () => {
  it("handle empty and tiny lists", () => {
    expect(mean([])).toBeNull();
    expect(median([])).toBeNull();
    expect(stdev([])).toBeNull();
    expect(stdev([5])).toBeNull();
  });

  it("compute the usual values", () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
  });
});
