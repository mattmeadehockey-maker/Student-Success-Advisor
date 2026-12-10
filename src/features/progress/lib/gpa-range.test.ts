import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import type { CourseGradeInput, GradeItem } from "@/shared/grades";
import { gpaRange, projectSemester, type RangeCourse } from "./gpa-range";

const item = (id: string, score: number | null): GradeItem => ({
  id,
  categoryId: "all",
  pointsPossible: 100,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
});

// One category: two graded scores (90, 80) and two open items.
const input: CourseGradeInput = {
  mode: "weighted",
  categories: [{ id: "all", name: "Work", weight: 100, dropLowest: 0 }],
  items: [item("a", 90), item("b", 80), item("c", null), item("d", null)],
};
const course = (over: Partial<RangeCourse> = {}): RangeCourse => ({
  input,
  gradedCredits: 4,
  targetGrade: "A",
  ...over,
});

describe("projectSemester", () => {
  it("orders low, likely and high", () => {
    const r = projectSemester([course()], DEFAULT_SCALE_ROWS);
    expect(r.credits).toBe(4);
    expect(r.points.low).toBeLessThanOrEqual(r.points.likely);
    expect(r.points.likely).toBeLessThanOrEqual(r.points.high);
  });

  it("skips Pass / Fail, no-credit and ungraded courses", () => {
    const none = { ...input, items: [item("c", null)] };
    const r = projectSemester(
      [course({ targetGrade: "Pass" }), course({ gradedCredits: null }), course({ input: none })],
      DEFAULT_SCALE_ROWS,
    );
    expect(r.credits).toBe(0);
    expect(gpaRange(r)).toBeNull();
  });

  it("uses a final grade for all three cases", () => {
    const r = projectSemester([course({ final: { grade: "B", gradeType: "letter", credits: 3 } })], DEFAULT_SCALE_ROWS);
    expect(r.credits).toBe(3);
    expect(r.points.low).toBe(r.points.high);
  });
});

describe("the goal case", () => {
  // Two scores (90, 80) and two open items: even 100% on both leaves the final well under an A.
  it("never exceeds the high case, and says which goals were out of reach", () => {
    const r = projectSemester([course({ code: "CHEM 201", targetGrade: "A" })], DEFAULT_SCALE_ROWS);
    expect(r.points.goal).toBeLessThanOrEqual(r.points.high);
    expect(r.points.goal).toBeGreaterThanOrEqual(r.points.low);
    expect(r.capped).toHaveLength(1);
    expect(r.capped[0]).toMatchObject({ code: "CHEM 201", goal: "A" });
  });

  it("counts a reachable goal as typed", () => {
    const r = projectSemester([course({ targetGrade: "C" })], DEFAULT_SCALE_ROWS);
    expect(r.capped).toEqual([]);
    expect(r.points.goal).toBe(2 * 4); // C is 2.0 points over 4 credits
  });

  it("uses the final grade, and leaves Pass / Fail out", () => {
    const fin = projectSemester(
      [course({ targetGrade: "A", final: { grade: "B", gradeType: "letter", credits: 3 } })],
      DEFAULT_SCALE_ROWS,
    );
    expect(fin.points.goal).toBe(fin.points.high);
    expect(projectSemester([course({ targetGrade: "Pass" })], DEFAULT_SCALE_ROWS).credits).toBe(0);
  });

  it("is in the range as a GPA between low and high", () => {
    const r = gpaRange(projectSemester([course({ targetGrade: "A" })], DEFAULT_SCALE_ROWS), {
      credits: 60,
      qualityPoints: 180,
    })!;
    expect(r.goal).toBeLessThanOrEqual(r.high);
    expect(r.goal).toBeGreaterThanOrEqual(r.low);
  });
});

describe("gpaRange", () => {
  it("blends earlier credits into the cumulative range", () => {
    const sem = projectSemester([course()], DEFAULT_SCALE_ROWS);
    const alone = gpaRange(sem)!;
    const blended = gpaRange(sem, { credits: 60, qualityPoints: 60 * 3 })!;
    expect(alone.high).toBeGreaterThanOrEqual(alone.low);
    expect(Math.abs(blended.high - blended.low)).toBeLessThan(alone.high - alone.low + 1e-9);
    expect(blended.likely).toBeGreaterThan(2.9);
  });
});

describe("expectations (the course-by-course explanation)", () => {
  it("lists each course in progress with today's grade, the expected finish and what is left", () => {
    const r = projectSemester([course({ code: "CHEM 201" })], DEFAULT_SCALE_ROWS);
    expect(r.expectations).toHaveLength(1);
    const e = r.expectations[0];
    expect(e).toMatchObject({ code: "CHEM 201", credits: 4, nowPercent: 85 });
    // Two scores of 90 and 80 on "Work": the two open items are counted at that 85% average.
    expect(e.likelyPercent).toBeCloseTo(85, 5);
    expect(e.left).toEqual([{ kind: "other", label: "Other", count: 2, usual: 85, fromCourse: false }]);
  });

  it("leaves out finished, pass/fail and no-credit courses", () => {
    const r = projectSemester(
      [
        course({ final: { grade: "B", gradeType: "letter", credits: 3 } }),
        course({ targetGrade: "Pass" }),
        course({ gradedCredits: null }),
      ],
      DEFAULT_SCALE_ROWS,
    );
    expect(r.expectations).toEqual([]);
  });
});
