import { describe, expect, it } from "vitest";
import type { CourseGradeInput, GradeItem } from "@/shared/grades";
import { buildWhatIf, neededOn, projectFinal, usualScores } from "./what-if";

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
