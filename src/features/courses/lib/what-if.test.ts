import { describe, expect, it } from "vitest";
import type { CourseGradeInput, GradeItem } from "@/shared/grades";
import { currentGrade } from "@/shared/grades";
import {
  buildWhatIf,
  compareScenario,
  decodeScenario,
  editOverrides,
  encodeScenario,
  gpaDelta,
  neededForGoal,
  neededOn,
  presetEdits,
  projectFinal,
  usualScores,
} from "./what-if";

const item = (id: string, categoryId: string, score: number | null): GradeItem => ({
  id,
  categoryId,
  pointsPossible: 100,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
});

// Exams 60%: e1 80, e2 60 graded, e3 open. Homework 40%: h1 100, h2 100 graded, h3 open.
const input: CourseGradeInput = {
  mode: "weighted",
  categories: [
    { id: "ex", name: "Exams", weight: 60, dropLowest: 0 },
    { id: "hw", name: "Homework", weight: 40, dropLowest: 0 },
  ],
  items: [
    item("e1", "ex", 80),
    item("e2", "ex", 60),
    item("e3", "ex", null),
    item("h1", "hw", 100),
    item("h2", "hw", 100),
    item("h3", "hw", null),
  ],
};

describe("buildWhatIf", () => {
  const model = buildWhatIf(input, 80);
  it("locks in earned points and measures open share", () => {
    // exams 140/300 -> 46.67% * .6 = 28; homework 200/300 -> 66.67% * .4 = 26.67 ; zero policy counts open as 0
    expect(model.earnedPercent).toBeCloseTo(28 + 26.667, 2);
    expect(model.remainingShare).toBeCloseTo(20 + 13.333, 2);
  });
  it("uses the average of the same kind of work", () => {
    const exam = model.rows.find((r) => r.id === "e3")!;
    expect(exam.usualPercent).toBeCloseTo(70);
    expect(exam.usualSource).toBe("kind");
  });
  it("falls back to the course percent with too few samples", () => {
    const sparse = buildWhatIf({ ...input, items: input.items.filter((i) => i.id !== "e2") }, 77);
    const exam = sparse.rows.find((r) => r.id === "e3")!;
    expect(exam.usualPercent).toBe(77);
    expect(exam.usualSource).toBe("course");
  });
});

describe("projectFinal and neededOn", () => {
  it("projects at usual scores", () => {
    const model = buildWhatIf(input, 80);
    // e3 at 70 -> exams 210/300 = 70% *.6 = 42; h3 at 100 -> homework 300/300 *.4 = 40
    expect(projectFinal(input, usualScores(model))).toBeCloseTo(82, 1);
  });
  it("solves the needed percent on one item", () => {
    // goal 85, h3 at 100 (+40 from homework): exams must give 45 -> 75% overall -> 225/300 -> e3 = 85
    const need = neededOn(input, "e3", { h3: 100 }, 85)!;
    expect(need).toBeCloseTo(85, 1);
  });
  it("reports unreachable goals", () => {
    expect(neededOn(input, "h3", { e3: 0 }, 200)).toBeNull();
  });
  it("returns 0 when already met", () => {
    expect(neededOn(input, "e3", { h3: 100 }, 10)).toBe(0);
  });
});

describe("the What if sandbox", () => {
  it("with no edits, the what-if grade is the real grade", () => {
    const c = compareScenario(input, {});
    expect(c.after).toEqual(c.before);
    expect(c.percentChange).toBe(0);
    expect(c.before.percent).toBeCloseTo(currentGrade(input).percent!, 9);
  });

  it("changing a graded score moves the grade and leaves the real one alone", () => {
    const real = currentGrade(input).percent!;
    const c = compareScenario(input, { e2: 100 }); // regrade: exam 2 from 60 to 100
    // exams (80+100)/200 = 90% * .6 = 54, homework 100% * .4 = 40 -> 94
    expect(c.after.percent).toBeCloseTo(94, 6);
    expect(c.before.percent).toBeCloseTo(real, 9);
    expect(c.percentChange).toBeCloseTo(94 - real, 6);
    expect(input.items.find((i) => i.id === "e2")!.score).toBe(60); // the input is untouched
  });

  it("ignores edits on unknown or excused items", () => {
    const excused: CourseGradeInput = {
      ...input,
      items: input.items.map((i) => (i.id === "h1" ? { ...i, status: "excused" as const, score: null } : i)),
    };
    expect(editOverrides(excused, { h1: 0, nope: 50 })).toEqual({});
  });

  it("works out the score needed on the final for a letter", () => {
    // Everything else held at usual: h3 at the homework average (100), so the exam must carry the rest.
    const r = neededForGoal(input, "e3", 80, {}, 80);
    expect(r.status).toBe("needed");
    if (r.status === "needed") {
      // grade with e3 = x, h3 = 100: exams (140+x)/300*60, homework 300/300*40 = 40 -> need 80
      // (140 + x) / 5 + 40 = 80  ->  x = 60
      expect(r.percent).toBeCloseTo(60, 4);
    }
  });

  it("says plainly when a letter can't be reached, and names the best possible", () => {
    const poor: CourseGradeInput = {
      ...input,
      scale: [
        { letter: "A", minPercent: 90 },
        { letter: "B", minPercent: 80 },
        { letter: "F", minPercent: 0 },
      ],
      items: input.items.map((i) => (i.id === "e1" ? { ...i, score: 20 } : i)),
    };
    const r = neededForGoal(poor, "e3", 90, {}, 70);
    expect(r.status).toBe("impossible");
    expect(r.bestPercent).toBeLessThan(90);
    expect(r.bestLetter).not.toBeNull();
  });

  it("reports a letter as locked when even 0% on the item reaches it", () => {
    const r = neededForGoal(input, "e3", 20, {}, 80);
    expect(r.status).toBe("locked");
  });

  it("counts a drop-lowest rule when working out what is needed", () => {
    // Quizzes drop the lowest one. q1 is 0, q2 is 100, q3 is open: with q1 dropped, q3 only has to beat nothing.
    const quizzes: CourseGradeInput = {
      mode: "weighted",
      categories: [{ id: "qz", name: "Quizzes", weight: 100, dropLowest: 1 }],
      items: [item("q1", "qz", 0), item("q2", "qz", 100), item("q3", "qz", null)],
    };
    // Whatever q3 scores, q1 (0) is the lowest and is dropped when q3 > 0; at q3 = 0 one of the zeros is dropped.
    // Final = (100 + q3) / 200: for 80% q3 must be 60.
    const r = neededForGoal(quizzes, "q3", 80, {}, 50);
    expect(r.status).toBe("needed");
    if (r.status === "needed") expect(r.percent).toBeCloseTo(60, 4);
  });

  it("lets extra credit lift the what-if grade past what regular work could", () => {
    const withBonus: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [
        { id: "a", categoryId: null, pointsPossible: 100, score: 90, status: "graded", isExtraCredit: false },
        { id: "b", categoryId: null, pointsPossible: 10, score: null, status: "upcoming", isExtraCredit: true },
      ],
    };
    expect(compareScenario(withBonus, {}).after.percent).toBeCloseTo(90, 6);
    expect(compareScenario(withBonus, { b: 100 }).after.percent).toBeCloseTo(100, 6);
  });

  it("fills every item still to come with a preset and never touches graded scores", () => {
    const perfect = presetEdits(input, "perfect", 80);
    expect(perfect).toEqual({ e3: 100, h3: 100 });
    const seventy = presetEdits(input, "seventy", 80);
    expect(seventy).toEqual({ e3: 70, h3: 70 });
    const usual = presetEdits(input, "usual", 80);
    expect(usual.e3).toBeCloseTo(70, 4); // exam average
    expect(usual.h3).toBeCloseTo(100, 4); // homework average
  });

  it("'skip the next one' zeroes the soonest item and keeps the rest at usual", () => {
    const skip = presetEdits(input, "skip-next", 80, ["h3", "e3"]);
    expect(skip.h3).toBe(0);
    expect(skip.e3).toBeCloseTo(70, 4);
  });

  it("round-trips a scenario through the address bar and drops anything bad", () => {
    const text = encodeScenario({ e2: 100, h3: 72.46 });
    expect(decodeScenario(text, input)).toEqual({ e2: 100, h3: 72.5 });
    expect(decodeScenario("nope:50,e2:abc,h3:5000,:3", input)).toEqual({ h3: 200 });
    expect(decodeScenario(undefined, input)).toEqual({});
    expect(decodeScenario("x".repeat(5000), input)).toEqual({});
  });

  it("turns two letters into a GPA difference", () => {
    const points = { A: 4, "A-": 3.7, B: 3 };
    expect(gpaDelta("B", "A", points)).toBeCloseTo(1, 9);
    expect(gpaDelta("A", "B", points)).toBeCloseTo(-1, 9);
    expect(gpaDelta("A", "Z", points)).toBeNull();
    expect(gpaDelta(null, "A", points)).toBeNull();
  });
});
