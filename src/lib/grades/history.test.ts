import { describe, expect, it } from "vitest";
import { gradeHistory } from "./history";
import type { CourseGradeInput } from "./types";

const d = (day: number) => new Date(Date.UTC(2026, 8, day));

describe("gradeHistory", () => {
  // Points mode: a 8/10 (Sep 5), b 10/10 (Sep 12), c 5/10 (Sep 19), d ungraded.
  const course: CourseGradeInput = {
    mode: "points",
    categories: [],
    items: [
      { id: "a", categoryId: null, score: 8, pointsPossible: 10, status: "graded", isExtraCredit: false },
      { id: "b", categoryId: null, score: 10, pointsPossible: 10, status: "graded", isExtraCredit: false },
      { id: "c", categoryId: null, score: 5, pointsPossible: 10, status: "graded", isExtraCredit: false },
      { id: "d", categoryId: null, score: null, pointsPossible: 10, status: "upcoming", isExtraCredit: false },
    ],
  };

  it("replays the current grade after each grading event", () => {
    const points = gradeHistory(course, [
      { itemId: "c", at: d(19) },
      { itemId: "a", at: d(5) },
      { itemId: "b", at: d(12) },
    ]);
    expect(points.map((p) => p.at)).toEqual([d(5), d(12), d(19)]);
    expect(points[0].percent).toBeCloseTo(80, 9); // 8/10
    expect(points[1].percent).toBeCloseTo(90, 9); // 18/20
    expect(points[2].percent).toBeCloseTo(76.666667, 5); // 23/30
  });

  it("collapses events at the same instant into one point", () => {
    const points = gradeHistory(course, [
      { itemId: "a", at: d(5) },
      { itemId: "b", at: d(5) },
    ]);
    expect(points).toHaveLength(1);
    expect(points[0].percent).toBeCloseTo(90, 9);
  });

  it("returns nothing when there are no events", () => {
    expect(gradeHistory(course, [])).toEqual([]);
  });
});
