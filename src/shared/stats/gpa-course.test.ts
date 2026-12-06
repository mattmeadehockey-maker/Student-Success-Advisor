import { describe, expect, it } from "vitest";
import { currentGrade, letterFor } from "@/shared/grades";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import { toGpaCourse } from "./gpa-course";
import { buildSemester } from "./test-fixtures";

describe("toGpaCourse", () => {
  const courses = buildSemester();

  it("carries the course's id, code, target and graded credits over unchanged", () => {
    for (const c of courses) {
      expect(toGpaCourse(c)).toMatchObject({
        id: c.id,
        code: c.code,
        targetGrade: c.targetGrade,
        gradedCredits: c.gradedCredits,
      });
    }
  });

  it("gives the letter today from the course's own scale", () => {
    const c = courses[0];
    const percent = currentGrade(c.input).percent;
    expect(percent).not.toBeNull();
    // A scale where every grade is an A shows the course's scale is the one used, not the default.
    const generous = { ...c, input: { ...c.input, scale: [{ letter: "A", minPercent: 0 }] } };
    expect(toGpaCourse(generous).letter).toBe("A");
    expect(toGpaCourse(c).letter).toBe(letterFor(percent, c.input.scale!));
  });

  it("falls back to the default scale when the course has none", () => {
    const c = courses[0];
    const noScale = { ...c, input: { ...c.input, scale: undefined } };
    expect(toGpaCourse(noScale).letter).toBe(letterFor(currentGrade(c.input).percent, [...DEFAULT_GRADE_SCALE]));
  });
});
