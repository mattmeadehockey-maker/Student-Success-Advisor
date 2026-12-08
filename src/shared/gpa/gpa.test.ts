import { describe, expect, it } from "vitest";
import {
  checkGradeScale,
  computeGpa,
  cumulativeGpa,
  DEFAULT_SCALE_ROWS,
  defaultCreditsEarned,
  effectiveRow,
  gpaSummary,
  gradeTypeFor,
  parseCredits,
  parsePriorGpa,
  pointsFor,
  summarizeHistory,
  transcriptRowEffect,
  transcriptTotals,
  type GpaCourse,
  type HistoryRow,
  type TranscriptRow,
} from ".";
import { extractionToDraft } from "@/features/data/transcript/draft";
import { fakeExtraction } from "@/features/data/transcript/test-fixtures";

const course = (o: Partial<GpaCourse> & { id: string }): GpaCourse => ({
  code: o.id.toUpperCase(),
  targetGrade: "A",
  gradedCredits: 4,
  letter: "A",
  ...o,
});

describe("default scale", () => {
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

  it("works out the cumulative GPA if the newest semester ends at its goals", () => {
    const now = { id: "s1", name: "Fall 2026", courses: [course({ id: "a", targetGrade: "A", letter: "C" })] };
    const r = gpaSummary([now, spring], [], DEFAULT_SCALE_ROWS);
    expect(r.cumulative.gpa).toBe(2); // C and C today: (2*4 + 2*4) / 8
    expect(r.atGoals.gpa).toBe(3); // A goal and the old C: (4*4 + 2*4) / 8
  });

  it("counts a goal that is out of reach at the best grade still possible", () => {
    const now = {
      id: "s1",
      name: "Fall 2026",
      courses: [course({ id: "a", code: "CHEM 201", targetGrade: "A", letter: "C", bestLetter: "B" })],
    };
    const r = gpaSummary([now, spring], [], DEFAULT_SCALE_ROWS);
    expect(r.atGoals.gpa).toBe(2.5); // B (3) and the old C (2): (3*4 + 2*4) / 8
    expect(r.capped).toEqual([{ code: "CHEM 201", goal: "A", best: "B" }]);
  });

  it("leaves a reachable goal, or one with no known best grade, alone", () => {
    const reachable = {
      id: "s1",
      name: "Fall 2026",
      courses: [course({ id: "a", targetGrade: "B", letter: "C", bestLetter: "A" })],
    };
    expect(gpaSummary([reachable, spring], [], DEFAULT_SCALE_ROWS).capped).toEqual([]);
    const unknown = { ...reachable, courses: [course({ id: "a", targetGrade: "A", letter: "C" })] };
    const r = gpaSummary([unknown, spring], [], DEFAULT_SCALE_ROWS);
    expect(r.capped).toEqual([]);
    expect(r.atGoals.gpa).toBe(3);
  });

  it("leaves pass/fail goals out of the goals GPA", () => {
    const now = { id: "s1", name: "Fall 2026", courses: [course({ id: "a", targetGrade: "Pass", letter: null })] };
    expect(gpaSummary([now, spring], [], DEFAULT_SCALE_ROWS).atGoals.gpa).toBe(2);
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

  it("is just the earlier GPA when nothing this semester counts", () => {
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

describe("transcript rows in the GPA", () => {
  const rows = DEFAULT_SCALE_ROWS;
  const r = (over: Partial<TranscriptRow>): TranscriptRow => ({
    code: "X 100",
    grade: "A",
    gradeType: "letter",
    creditsAttempted: 4,
    creditsEarned: 4,
    ...over,
  });

  it("counts a letter grade in the GPA and the credits, and an F only as attempted", () => {
    expect(transcriptRowEffect(r({ grade: "B+" }), rows)).toEqual({
      attempted: 4,
      earned: 4,
      gpaCredits: 4,
      qualityPoints: 13.32,
    });
    expect(transcriptRowEffect(r({ grade: "F", creditsEarned: 0 }), rows)).toMatchObject({
      attempted: 4,
      earned: 0,
      gpaCredits: 4,
      qualityPoints: 0,
    });
    expect(transcriptRowEffect(r({ grade: "A+" }), rows).qualityPoints).toBe(16); // an A+ counts as an A
  });

  it("credits pass/fail, transfer and AP toward credits but never the GPA", () => {
    expect(transcriptRowEffect(r({ grade: "P", gradeType: "pass-fail" }), rows)).toEqual({
      attempted: 4,
      earned: 4,
      gpaCredits: 0,
      qualityPoints: 0,
    });
    expect(transcriptRowEffect(r({ grade: "TR", gradeType: "transfer" }), rows)).toEqual({
      attempted: 0,
      earned: 4,
      gpaCredits: 0,
      qualityPoints: 0,
    });
    expect(transcriptRowEffect(r({ grade: "5", gradeType: "ap-test" }), rows)).toEqual({
      attempted: 0,
      earned: 4,
      gpaCredits: 0,
      qualityPoints: 0,
    });
  });

  it("counts a withdrawal and an incomplete as attempted, earning nothing and out of the GPA", () => {
    for (const gradeType of ["withdrawal", "incomplete"] as const)
      expect(transcriptRowEffect(r({ grade: "W", gradeType, creditsEarned: 4 }), rows)).toEqual({
        attempted: 4,
        earned: 0,
        gpaCredits: 0,
        qualityPoints: 0,
      });
  });

  it("counts a course in progress, and a repeated earlier try, toward nothing", () => {
    for (const gradeType of ["in-progress", "repeated"] as const)
      expect(transcriptRowEffect(r({ grade: null, gradeType }), rows)).toEqual({
        attempted: 0,
        earned: 0,
        gpaCredits: 0,
        qualityPoints: 0,
      });
  });

  it("leaves a letter that is not on the scale out and says so", () => {
    expect(transcriptRowEffect(r({ grade: "Z" }), rows)).toMatchObject({ gpaCredits: 0, noPoints: true });
    expect(transcriptTotals([r({ code: "Q 1", grade: "Z" })], rows).noPoints).toEqual(["Q 1"]);
  });

  it("adds up every kind of row the way a registrar does, with fractional credits", () => {
    const t = transcriptTotals(
      [
        r({ grade: "A" }),
        r({ grade: "B", creditsAttempted: 2.5, creditsEarned: 2.5 }),
        r({ grade: "P", gradeType: "pass-fail", creditsAttempted: 2, creditsEarned: 2 }),
        r({ grade: "W", gradeType: "withdrawal", creditsEarned: 0 }),
        r({ grade: null, gradeType: "in-progress", creditsEarned: 0 }),
        r({ grade: "TR", gradeType: "transfer", creditsAttempted: 3, creditsEarned: 3 }),
        r({ grade: "A", gradeType: "repeated", creditsEarned: 0 }),
      ],
      rows,
    );
    expect(t).toMatchObject({ creditsAttempted: 12.5, creditsEarned: 11.5, gpaCredits: 6.5, gradePoints: 23.5 });
    expect(t.gpa).toBe(3.62); // 23.5 / 6.5
    expect(transcriptTotals([], rows).gpa).toBeNull();
  });

  it("guesses the grade type from what is printed, and what a pass or a fail earns", () => {
    expect(["A-", "In Progress", "W", "I", "P", "NP", "TR", "AP", "Repeat"].map(gradeTypeFor)).toEqual([
      "letter",
      "in-progress",
      "withdrawal",
      "incomplete",
      "pass-fail",
      "pass-fail",
      "transfer",
      "ap-test",
      "repeated",
    ]);
    expect(defaultCreditsEarned("letter", "F", 4)).toBe(0);
    expect(defaultCreditsEarned("letter", "D", 4)).toBe(4);
    expect(defaultCreditsEarned("pass-fail", "NP", 2)).toBe(0);
    expect(defaultCreditsEarned("withdrawal", "W", 4)).toBe(0);
    expect(defaultCreditsEarned("transfer", "TR", 3)).toBe(3);
  });

  it("uses the student's own scale for the points", () => {
    const custom = rows.map((x) => (x.letter === "A-" ? { ...x, points: 3.7 } : x));
    expect(transcriptRowEffect(r({ grade: "A-" }), custom).qualityPoints).toBeCloseTo(14.8);
  });
});

describe("cumulative GPA with a transcript", () => {
  const hist = (over: Partial<HistoryRow>): HistoryRow => ({
    code: "X 100",
    grade: "A",
    gradeType: "letter",
    creditsAttempted: 4,
    creditsEarned: 4,
    matchedCourseId: null,
    gradeChoice: null,
    gradeOverride: null,
    creditsChoice: null,
    creditsOverride: null,
    ...over,
  });

  it("reproduces the sample transcript's official 3.76 from its extracted rows", () => {
    const rowsOf = extractionToDraft(fakeExtraction()).terms.flatMap((t) => t.courses);
    expect(transcriptTotals(rowsOf, DEFAULT_SCALE_ROWS)).toMatchObject({
      gpa: 3.76,
      creditsEarned: 50,
      gpaCredits: 48,
    });
    const h = summarizeHistory(
      rowsOf.map((c) => hist(c)),
      DEFAULT_SCALE_ROWS,
    );
    expect(h.totals.gpa).toBe(3.76);
    expect(h.prior?.credits).toBe(48);
  });

  it("blends the history with today's courses, and drops the hand-entered earlier GPA", () => {
    const h = summarizeHistory([hist({ grade: "A" })], DEFAULT_SCALE_ROWS); // 4.00 over 4 credits
    const now = [course({ id: "a", letter: "B", gradedCredits: 4 })]; // 3.00 over 4 credits
    expect(cumulativeGpa(now, DEFAULT_SCALE_ROWS, { gpa: 2, credits: 100 }, h)).toMatchObject({
      gpa: 3.5,
      credits: 8,
      priorCredits: 4,
    });
    // No transcript: the hand-entered GPA is used as before.
    expect(cumulativeGpa(now, DEFAULT_SCALE_ROWS, { gpa: 2, credits: 4 }, null).gpa).toBe(2.5);
  });

  it("counts a course the transcript already has once, through the transcript", () => {
    const h = summarizeHistory([hist({ grade: "A", matchedCourseId: "a" })], DEFAULT_SCALE_ROWS);
    const same = [course({ id: "a", letter: "B", gradedCredits: 4 })]; // the app's own (different) grade is not added
    expect(cumulativeGpa(same, DEFAULT_SCALE_ROWS, null, h)).toMatchObject({ gpa: 4, credits: 4 });
    expect(h.replacedCourseIds.has("a")).toBe(true);
  });

  it("leaves a course in progress to the app, which keeps counting it", () => {
    const h = summarizeHistory(
      [hist({ grade: null, gradeType: "in-progress", matchedCourseId: "a" })],
      DEFAULT_SCALE_ROWS,
    );
    expect(h.replacedCourseIds.size).toBe(0);
    expect(h.prior).toBeNull();
    const now = [course({ id: "a", letter: "B", gradedCredits: 4 })];
    expect(cumulativeGpa(now, DEFAULT_SCALE_ROWS, null, h).gpa).toBe(3);
  });

  it("follows the student's choice to keep the app's grade or credits", () => {
    const kept = hist({
      grade: "B",
      gradeChoice: "app",
      gradeOverride: "A",
      creditsChoice: "app",
      creditsOverride: 3,
      matchedCourseId: "a",
    });
    expect(effectiveRow(kept)).toMatchObject({ grade: "A", creditsAttempted: 3, creditsEarned: 3 });
    expect(summarizeHistory([kept], DEFAULT_SCALE_ROWS).totals).toMatchObject({
      gpa: 4,
      gpaCredits: 3,
      creditsEarned: 3,
    });
    // Keeping the transcript's value changes nothing.
    const same = hist({ grade: "B", gradeChoice: "transcript" });
    expect(effectiveRow(same)).toBe(same);
    // An overridden F earns no credits.
    expect(effectiveRow(hist({ gradeChoice: "app", gradeOverride: "F" })).creditsEarned).toBe(0);
  });

  it("repeats: the earlier try is marked repeated and counts for nothing, so the retake stands alone", () => {
    const h = summarizeHistory(
      [
        hist({ code: "ACC 1000", grade: "D", gradeType: "repeated", creditsEarned: 0 }),
        hist({ code: "ACC 1000", grade: "B" }),
      ],
      DEFAULT_SCALE_ROWS,
    );
    expect(h.totals).toMatchObject({ gpa: 3, gpaCredits: 4, creditsEarned: 4, creditsAttempted: 4 });
  });

  it("gpaSummary returns the transcript's credits earned, and null without one", () => {
    const h = summarizeHistory(
      [hist({}), hist({ grade: "TR", gradeType: "transfer", creditsEarned: 3 })],
      DEFAULT_SCALE_ROWS,
    );
    const s = gpaSummary([{ id: "s", name: "Fall", courses: [] }], [], DEFAULT_SCALE_ROWS, null, h);
    expect(s.creditsEarned).toBe(7);
    expect(s.cumulative.gpa).toBe(4);
    expect(gpaSummary([], [], DEFAULT_SCALE_ROWS).creditsEarned).toBeNull();
  });
});
