import { describe, expect, it } from "vitest";
import { semesterBar } from "./semester-bar";

const course = (id: string, gradedShare: number) => ({ courseId: id, code: id, color: "#000", gradedShare });

describe("semesterBar", () => {
  it("averages the courses equally", () => {
    const bar = semesterBar([course("a", 60), course("b", 40), course("c", 20), course("d", 100)]);
    expect(bar.percent).toBeCloseTo(55);
    expect(bar.segments.map((s) => s.fill)).toEqual([60, 40, 20, 100]);
  });
  it("clamps odd values", () => {
    const bar = semesterBar([course("a", 130), course("b", -5), course("c", Number.NaN)]);
    expect(bar.segments.map((s) => s.fill)).toEqual([100, 0, 0]);
  });
  it("is empty with no courses", () => {
    expect(semesterBar([])).toEqual({ segments: [], percent: 0 });
  });
});
