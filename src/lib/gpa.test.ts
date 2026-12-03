import { describe, expect, it } from "vitest";
import {
  checkGradeScale,
  computeGpa,
  DEFAULT_SCALE_ROWS,
  gpaSummary,
  parseCredits,
  parsePriorGpa,
  pointsFor,
  type GpaCourse,
} from "./gpa";

const course = (o: Partial<GpaCourse> & { id: string }): GpaCourse => ({
  code: o.id.toUpperCase(),
  targetGrade: "A",
  gradedCredits: 4,
  letter: "A",
  ...o,
});

describe("Babson defaults", () => {
  it("matches the catalog's quality points", () => {
    const pts = Object.fromEntries(DEFAULT_SCALE_ROWS.map((r) => [r.letter, r.points]));
    expect(pts).toEqual({
      A: 4,
      "A-": 3.67,
      "B+": 3.33,
      B: 3,
      "B-": 2.67,
      "C+": 2.33,
      C: 2,
      "C-": 1.67,
      "D+": 1.33,
      D: 1,
      "D-": 0.67,
      F: 0,
    });
  });
  it("is itself a valid scale", () => {
    expect(checkGradeScale(DEFAULT_SCALE_ROWS.map((r) => ({ ...r })))).toMatchObject({ ok: true });
  });
});

describe("checkGradeScale", () => {
  const ok = [
    { letter: "A", minPercent: 90, points: 4 },
    { letter: "B", minPercent: 80, points: 3 },
    { letter: "F", minPercent: 0, points: 0 },
  ];
  it("sorts from the highest cutoff down", () => {
    const r = checkGradeScale([...ok].reverse());
    expect(r.ok && r.rows.map((x) => x.letter)).toEqual(["A", "B", "F"]);
  });
  it.each([
    ["not a list", "x"],
    ["too short", [ok[0]]],
    ["blank letter", [{ ...ok[0], letter: " " }, ok[2]]],
    ["long letter", [{ ...ok[0], letter: "ABCDE" }, ok[2]]],
    ["duplicate letter", [ok[0], { ...ok[1], letter: "a" }, ok[2]]],
    ["percent over 100", [{ ...ok[0], minPercent: 101 }, ok[2]]],
    ["percent not a number", [{ ...ok[0], minPercent: "90" }, ok[2]]],
    ["duplicate cutoff", [ok[0], { ...ok[1], minPercent: 90 }, ok[2]]],
    ["negative points", [{ ...ok[0], points: -1 }, ok[2]]],
    ["points too high", [{ ...ok[0], points: 7 }, ok[2]]],
    ["nothing starts at 0", [ok[0], ok[1]]],
  ])("refuses %s", (_name, input) => {
    expect(checkGradeScale(input)).toMatchObject({ ok: false });
  });
});

describe("pointsFor", () => {
  it("looks a letter up, and treats an A+ without its own row as A", () => {
    expect(pointsFor(DEFAULT_SCALE_ROWS, "B+")).toBe(3.33);
    expect(pointsFor(DEFAULT_SCALE_ROWS, "A+")).toBe(4);
    expect(pointsFor(DEFAULT_SCALE_ROWS, "E")).toBeNull();
  });
});

describe("parseCredits", () => {
  it("accepts whole numbers 1 to 12 and blank", () => {
    expect(parseCredits("4")).toBe(4);
    expect(parseCredits(" 12 ")).toBe(12);
    expect(parseCredits("")).toBeNull();
    for (const bad of ["0", "13", "3.5", "-1", "four", "1e1"]) expect(parseCredits(bad)).toBe("invalid");
  });
});

describe("computeGpa", () => {
  it("weights by credits and rounds to hundredths", () => {
    const r = computeGpa(
      [course({ id: "a", letter: "A", gradedCredits: 4 }), course({ id: "b", letter: "B+", gradedCredits: 2 })],
      DEFAULT_SCALE_ROWS,
    );
    expect(r).toMatchObject({ gpa: 3.78, credits: 6, counted: 2, skipped: [] }); // (16 + 6.66) / 6
  });

  it("leaves out pass/fail, no credits, no grade and unknown letters, and says why", () => {
    const r = computeGpa(
      [
        course({ id: "ok", letter: "A-", gradedCredits: 3 }),
        course({ id: "pf", targetGrade: "Pass", letter: "A" }),
        course({ id: "nc", gradedCredits: null }),
        course({ id: "ng", letter: null }),
        course({ id: "np", letter: "E" }),
      ],
      DEFAULT_SCALE_ROWS,
    );
    expect(r.gpa).toBe(3.67);
    expect(r.skipped.map((s) => [s.id, s.reason])).toEqual([
      ["pf", "pass-fail"],
      ["nc", "no-credits"],
      ["ng", "no-grade"],
      ["np", "no-points"],
    ]);
  });

  it("is null when nothing counts", () => {
    expect(computeGpa([], DEFAULT_SCALE_ROWS).gpa).toBeNull();
    expect(computeGpa([course({ id: "x", gradedCredits: null })], DEFAULT_SCALE_ROWS).gpa).toBeNull();
  });

  it("uses the student's own points", () => {
    const rows = [
      { letter: "A", minPercent: 90, points: 5 },
      { letter: "F", minPercent: 0, points: 0 },
    ];
    expect(computeGpa([course({ id: "a", letter: "A" })], rows).gpa).toBe(5);
  });
});

describe("gpaSummary", () => {
  const fall = { id: "s1", name: "Fall 2026", courses: [course({ id: "a", letter: "A" })] };
  const spring = { id: "s2", name: "Spring 2026", courses: [course({ id: "b", letter: "C" })] };

  it("takes the first semester in the student's order that has courses, plus a cumulative over all", () => {
    const empty = { id: "s0", name: "Spring 2027", courses: [] };
    const r = gpaSummary([empty, fall, spring], [], DEFAULT_SCALE_ROWS);
    expect(r.latest?.name).toBe("Fall 2026");
    expect(r.latest?.result.gpa).toBe(4);
    expect(r.cumulative.gpa).toBe(3); // (4*4 + 2*4) / 8
  });

  it("counts courses outside any semester in the cumulative only", () => {
    const r = gpaSummary([fall], [course({ id: "z", letter: "F" })], DEFAULT_SCALE_ROWS);
    expect(r.latest?.result.gpa).toBe(4);
    expect(r.cumulative.gpa).toBe(2);
  });

  it("has no latest semester when none has courses", () => {
    expect(gpaSummary([{ id: "s", name: "X", courses: [] }], [], DEFAULT_SCALE_ROWS).latest).toBeNull();
  });
});

describe("earlier grades (prior GPA)", () => {
  const rows = DEFAULT_SCALE_ROWS;
  const term = [course({ id: "a", letter: "A", gradedCredits: 4 })];

  it("blends a hand-entered GPA into the cumulative, weighted by credits", () => {
    const r = computeGpa(term, rows, { gpa: 3.2, credits: 60 });
    expect(r).toMatchObject({ gpa: 3.25, credits: 64, counted: 1, priorCredits: 60 }); // (3.2*60 + 4*4) / 64
  });

  it("is just the earlier GPA when nothing this term counts", () => {
    expect(computeGpa([], rows, { gpa: 3.42, credits: 30 })).toMatchObject({ gpa: 3.42, credits: 30, counted: 0 });
  });

  it("leaves the semester GPA alone and applies only to the cumulative", () => {
    const r = gpaSummary([{ id: "s", name: "Fall", courses: term }], [], rows, { gpa: 2, credits: 40 });
    expect(r.latest?.result.gpa).toBe(4);
    expect(r.cumulative.gpa).toBe(2.18); // (2*40 + 16) / 44
  });

  it("is unchanged without it", () => {
    expect(computeGpa(term, rows).priorCredits).toBe(0);
  });
});

describe("parsePriorGpa", () => {
  it("accepts a GPA with credits, or both empty to clear", () => {
    expect(parsePriorGpa("3.42", "60")).toEqual({ ok: true, prior: { gpa: 3.42, credits: 60 } });
    expect(parsePriorGpa(" 4 ", " 1 ")).toEqual({ ok: true, prior: { gpa: 4, credits: 1 } });
    expect(parsePriorGpa("", "")).toEqual({ ok: true, prior: null });
  });
  it.each([
    ["only a GPA", "3.4", ""],
    ["only credits", "", "30"],
    ["GPA over the maximum", "6.5", "30"],
    ["negative GPA", "-1", "30"],
    ["GPA that isn't a number", "abc", "30"],
    ["decimal credits", "3.4", "30.5"],
    ["zero credits", "3.4", "0"],
    ["too many credits", "3.4", "401"],
  ])("refuses %s", (_n, g, c) => {
    expect(parsePriorGpa(g, c)).toMatchObject({ ok: false });
  });
});
