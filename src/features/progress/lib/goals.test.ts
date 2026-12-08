import { describe, expect, it } from "vitest";
import type { GradeItem } from "@/shared/grades";
import type { StatsCourse } from "@/shared/stats/types";
import { goalRow } from "./goals";

const item = (id: string, categoryId: string, score: number | null): GradeItem => ({
  id,
  categoryId,
  pointsPossible: 100,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
});

const course = (targetGrade: string): StatsCourse =>
  ({
    id: "c1",
    code: "CHEM 201",
    name: "Chem",
    color: "#123456",
    gradedCredits: 3,
    targetGrade,
    passingPercent: null,
    termStartDate: "2026-09-01",
    weights: [],
    items: [],
    input: {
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
    },
  }) as unknown as StatsCourse;

describe("goalRow", () => {
  it("compares the needed average with the usual one", () => {
    // Usual: exam 70 (share 20), homework 100 (share 13.3) -> weighted 82. Goal B (83) needs a bit more.
    const row = goalRow(course("B"));
    expect(row.usual).toBeCloseTo(82, 0);
    expect(row.needed).not.toBeNull();
    expect(row.state === "stretch" || row.state === "on-pace").toBe(true);
    expect(row.gap).toBeCloseTo((row.needed as number) - (row.usual as number), 6);
  });
  it("is on pace when the goal is below what usual scores give", () => {
    expect(goalRow(course("C")).state).toBe("on-pace");
  });
  it("is out of reach when even 100% is not enough", () => {
    expect(goalRow(course("A")).state).toBe("out-of-reach");
  });
});
