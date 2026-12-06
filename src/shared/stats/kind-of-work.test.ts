import { describe, expect, it } from "vitest";
import { kindOfWork } from "./kind-of-work";

describe("kindOfWork", () => {
  it.each([
    ["Exam 1", "exam"],
    ["Midterm", "exam"],
    ["Final Exam", "exam"],
    ["Quizzes", "quiz"],
    ["Quiz 3", "quiz"],
    ["Attendance & Participation", "participation"],
    ["Group Project", "project"],
    ["Stakeholder Briefing", "project"],
    ["Reflection Papers", "project"],
    ["Homework Assignments", "homework"],
    ["Problem Sets", "homework"],
    ["HW", "homework"],
    ["Uncategorized", "other"],
    ["Extra Credit", "other"],
  ])("puts %s under %s", (name, type) => {
    expect(kindOfWork(name)).toBe(type);
  });

  it("reads 'Final Project' as a project and 'Final Exam' as an exam", () => {
    expect(kindOfWork("Final Project")).toBe("project");
    expect(kindOfWork("Final Exam")).toBe("exam");
  });
});
