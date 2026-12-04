import { describe, expect, it } from "vitest";
import { confidenceFor } from "./confidence";
import { CONFIDENCE_THRESHOLDS } from "./constants";

describe("confidenceFor", () => {
  it("hides a statistic built from fewer than 5 grades", () => {
    expect(confidenceFor(0)).toBe("hidden");
    expect(confidenceFor(4)).toBe("hidden");
  });

  it("calls 5 to 14 grades low, 15 to 29 medium, and 30 or more high", () => {
    expect(confidenceFor(5)).toBe("low");
    expect(confidenceFor(14)).toBe("low");
    expect(confidenceFor(15)).toBe("medium");
    expect(confidenceFor(29)).toBe("medium");
    expect(confidenceFor(30)).toBe("high");
    expect(confidenceFor(500)).toBe("high");
  });

  it("keeps the thresholds in one constant", () => {
    expect(CONFIDENCE_THRESHOLDS).toEqual({ low: 5, medium: 15, high: 30 });
  });
});
