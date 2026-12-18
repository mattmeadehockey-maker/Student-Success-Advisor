import { describe, expect, it } from "vitest";
import { compareFinal } from "./final-compare";

describe("compareFinal", () => {
  it("matches when letters agree and no percent given", () => {
    const r = compareFinal({
      reportedLetter: "A-",
      reportedPercent: null,
      calculatedPercent: 91.2,
      calculatedLetter: "A-",
    });
    expect(r.kind).toBe("same");
    expect(r.gap).toBeNull();
  });
  it("differs when letters disagree", () => {
    const r = compareFinal({
      reportedLetter: "A",
      reportedPercent: 94,
      calculatedPercent: 91.2,
      calculatedLetter: "A-",
    });
    expect(r.kind).toBe("differs");
    expect(r.gap).toBe(2.8);
    expect(r.message).toContain("91.20% (A-)");
    expect(r.message).toContain("The A is what counts");
  });
  it("differs when letters agree but percents are a point or more apart", () => {
    const r = compareFinal({
      reportedLetter: "A-",
      reportedPercent: 93,
      calculatedPercent: 91,
      calculatedLetter: "A-",
    });
    expect(r.kind).toBe("differs");
  });
  it("is unknown with nothing graded", () => {
    expect(
      compareFinal({ reportedLetter: "B", reportedPercent: null, calculatedPercent: null, calculatedLetter: null })
        .kind,
    ).toBe("unknown");
  });
  it("compares pass/fail by percent only", () => {
    expect(
      compareFinal({ reportedLetter: "Pass", reportedPercent: 80.4, calculatedPercent: 80, calculatedLetter: "B-" })
        .kind,
    ).toBe("same");
    expect(
      compareFinal({ reportedLetter: "Pass", reportedPercent: null, calculatedPercent: 80, calculatedLetter: "B-" })
        .kind,
    ).toBe("unknown");
  });
});
