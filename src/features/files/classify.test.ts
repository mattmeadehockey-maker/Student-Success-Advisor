import { describe, expect, it } from "vitest";
import { classifyText } from "./classify";

describe("classifyText", () => {
  it("spots a syllabus", () => {
    const t =
      "CHEM 201 Syllabus. Instructor: Dr. Lee. Office hours: Tue 2-4. Grading policy: midterm 25%, final exam 25%, quizzes 20%. Week 1: Atoms.";
    expect(classifyText(t)).toEqual({ kind: "syllabus", confidence: "sure" });
  });
  it("spots a transcript", () => {
    const t =
      "Unofficial Academic Transcript. Fall 2025. Credits attempted 16, credits earned 16. Term GPA 3.4. Cumulative GPA 3.5. Dean's List.";
    expect(classifyText(t).kind).toBe("transcript");
  });
  it("spots a Workday academic progress report, even though it names requirements and terms", () => {
    const t =
      "View My Academic Progress. Program of Study: Business Administration. Requirement: Foundation Requirements. Status: Satisfied. Requirement: Finance Concentration Requirements. Status: Not Satisfied. Remaining: 8 Credits. Registrations Used: FIN 3500 Fall 2025 A-. Cumulative GPA 3.5";
    expect(classifyText(t)).toEqual({ kind: "progress", confidence: "sure" });
  });
  it("spots a handbook", () => {
    expect(
      classifyText("Undergraduate Student Handbook 2026. Table of contents. Student life and student conduct.").kind,
    ).toBe("handbook");
  });
  it("spots degree requirements", () => {
    const t =
      "Finance concentration requirements. Required courses: FIN 3520 and ACC 2000. Elective courses: two of the following. Total credits 12.";
    expect(classifyText(t).kind).toBe("requirements");
  });
  it("spots a policy", () => {
    const t =
      "Academic integrity policy. The honor code applies to all students. Violations are reported. Grade appeal and withdrawal policy follows.";
    expect(classifyText(t).kind).toBe("policy");
  });
  it("asks when nothing stands out", () => {
    expect(classifyText("Lorem ipsum dolor sit amet, a letter from the dean about parking.")).toEqual({
      kind: "other",
      confidence: "unsure",
    });
  });
  it("is unsure when two kinds tie", () => {
    const t = "Course syllabus with an academic integrity policy and honor code. Office hours Monday.";
    expect(classifyText(t).confidence).toBe("unsure");
  });
});
