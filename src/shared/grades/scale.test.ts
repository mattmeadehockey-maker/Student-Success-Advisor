import { describe, expect, it } from "vitest";
import { isValidTarget, letterFor, minPercentFor, passingPercentFor, PASS_TARGET, targetPercentFor } from "./scale";
import { selectKept } from "./drop";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

describe("letterFor", () => {
  it("uses the default 93/90/87/… scale", () => {
    expect(letterFor(100)).toBe("A");
    expect(letterFor(93)).toBe("A");
    expect(letterFor(92.99)).toBe("A-");
    expect(letterFor(87)).toBe("B+");
    expect(letterFor(60)).toBe("D-");
    expect(letterFor(59.99)).toBe("F");
    expect(letterFor(0)).toBe("F");
  });

  it("rounds to 2 decimals so float noise doesn't cost a letter", () => {
    expect(letterFor(92.999999999)).toBe("A");
    expect(letterFor(92.994)).toBe("A-");
  });

  it("extra credit above 100 is still an A", () => {
    expect(letterFor(104.2)).toBe("A");
  });

  it("returns null for null / non-finite", () => {
    expect(letterFor(null)).toBeNull();
    expect(letterFor(Number.NaN)).toBeNull();
  });

  it("accepts a custom scale in any order", () => {
    const scale = [
      { letter: "C", minPercent: 70 },
      { letter: "A", minPercent: 90 },
      { letter: "B", minPercent: 80 },
    ];
    expect(letterFor(85, scale)).toBe("B");
    expect(letterFor(91, scale)).toBe("A");
    expect(letterFor(50, scale)).toBeNull(); // below every cutoff
  });
});

describe("minPercentFor", () => {
  it("finds a letter's cutoff", () => {
    expect(minPercentFor("A")).toBe(93);
    expect(minPercentFor("B-", DEFAULT_GRADE_SCALE)).toBe(80);
    expect(minPercentFor("Z")).toBeNull();
  });
});

describe("selectKept", () => {
  const c = (id: string, score: number, possible: number) => ({ id, score, possible });

  it("keeps everything when keepCount ≥ candidates", () => {
    expect(selectKept([c("a", 1, 2)], 3)).toHaveLength(1);
  });

  it("keeps nothing when keepCount is 0", () => {
    expect(selectKept([c("a", 1, 2)], 0)).toEqual([]);
  });

  it("matches brute force on a mixed-point set", () => {
    const cands = [c("a", 9, 10), c("b", 1, 2), c("c", 70, 100), c("d", 14, 25), c("e", 3, 3)];
    const ratio = (s: typeof cands) => s.reduce((x, k) => x + k.score, 0) / s.reduce((x, k) => x + k.possible, 0);
    for (let k = 1; k <= cands.length; k++) {
      let best = -1;
      for (let mask = 0; mask < 1 << cands.length; mask++) {
        const subset = cands.filter((_, i) => mask & (1 << i));
        if (subset.length === k) best = Math.max(best, ratio(subset));
      }
      expect(ratio(selectKept(cands, k))).toBeCloseTo(best, 12);
    }
  });

  it("accounts for fixed (never-drop) totals", () => {
    // fixed 2/10; candidates 5/10 and 9/10, keep 1 → keep 9/10
    expect(selectKept([c("b", 5, 10), c("c", 9, 10)], 1, { score: 2, possible: 10 }).map((k) => k.id)).toEqual(["c"]);
  });
});

describe("targets", () => {
  // A syllabus where an A takes 93.5, not the default 93.
  const aqm = [
    { letter: "A", minPercent: 93.5 },
    { letter: "A-", minPercent: 90 },
    { letter: "B", minPercent: 83 },
    { letter: "C", minPercent: 73 },
    { letter: "D", minPercent: 63 },
    { letter: "F", minPercent: 0 },
  ];

  it("takes a letter's percent from the course's own scale", () => {
    expect(targetPercentFor("A", aqm)).toBe(93.5);
    expect(targetPercentFor("A")).toBe(93);
    expect(letterFor(93.2, aqm)).toBe("A-");
  });

  it("uses the lowest passing letter when no passing line is set", () => {
    expect(passingPercentFor(aqm)).toBe(63);
    expect(passingPercentFor([...DEFAULT_GRADE_SCALE])).toBe(60);
    expect(targetPercentFor(PASS_TARGET, aqm)).toBe(63);
  });

  it("lets the student's own passing line win", () => {
    expect(passingPercentFor(aqm, 70)).toBe(70);
    expect(targetPercentFor(PASS_TARGET, aqm, 73)).toBe(73);
    expect(passingPercentFor(aqm, 0)).toBe(0);
  });

  it("accepts Pass or a letter on the scale, nothing else", () => {
    expect(isValidTarget(PASS_TARGET, aqm)).toBe(true);
    expect(isValidTarget("A-", aqm)).toBe(true);
    expect(isValidTarget("B+", aqm)).toBe(false);
  });
});
