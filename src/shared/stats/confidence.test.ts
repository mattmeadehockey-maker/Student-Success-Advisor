import { describe, expect, it } from "vitest";
import { confidenceFor, confidenceText } from "./confidence";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";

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

describe("confidenceText", () => {
  it("names the amount of data and shows the count", () => {
    expect(confidenceText(2)).toBe("Not enough data yet");
    expect(confidenceText(6)).toBe("Limited data · 6 grades");
    expect(confidenceText(14)).toBe("Limited data · 14 grades");
    expect(confidenceText(15)).toBe("Some data · 15 grades");
    expect(confidenceText(38)).toBe("Strong data · 38 grades");
  });
});
