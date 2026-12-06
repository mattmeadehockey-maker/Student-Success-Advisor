import { describe, expect, it } from "vitest";
import { sameCategory, sameWork, suggestCategory } from "./filing";

// The syllabus categories from a real course (AQM 2000).
const syllabus = [
  { id: "att", name: "Attendance & Participation" },
  { id: "hw", name: "Homework Assignments" },
  { id: "e1", name: "Exam 1" },
  { id: "e2", name: "Exam 2" },
  { id: "brief", name: "Stakeholder Briefing" },
  { id: "final", name: "Final Exam" },
];

describe("suggestCategory", () => {
  it("matches a title that is the category name", () => {
    expect(suggestCategory("Exam 1", "Exams", syllabus)).toBe("e1");
    expect(suggestCategory("Exam 2", "Exams", syllabus)).toBe("e2");
    expect(suggestCategory("Final Exam", "Exams", syllabus)).toBe("final");
    expect(suggestCategory("Stakeholder Briefing ", "Other", syllabus)).toBe("brief");
    expect(suggestCategory("Attendance & Participation", "Other", syllabus)).toBe("att");
  });

  it("matches a title that contains the category's key word", () => {
    expect(suggestCategory("Homework: Trees ", "Homework", syllabus)).toBe("hw");
    expect(suggestCategory("Homework: Naive Bayes' ", "Homework", syllabus)).toBe("hw");
  });

  it("treats plurals as the same word", () => {
    const cats = [
      { id: "q", name: "Quizzes" },
      { id: "l", name: "Labs" },
      { id: "c", name: "Case Studies" },
    ];
    expect(suggestCategory("Quiz 4", "Quiz Group", cats)).toBe("q");
    expect(suggestCategory("Lab report 2", "Lab Work", cats)).toBe("l");
    expect(suggestCategory("Case: Netflix", "Case Study", cats)).toBe("c");
  });

  it("falls back to the Canvas group name", () => {
    expect(suggestCategory("Prework: Introduce Yourself (Video)", "Homework", syllabus)).toBe("hw");
  });

  it("leaves things alone when nothing fits", () => {
    expect(suggestCategory("Quiz 1", "Quizzes", syllabus)).toBeNull();
    expect(suggestCategory("Practice Questions (not graded)", "Other", syllabus)).toBeNull();
    expect(suggestCategory("Sample Exam 2 Questions", "Other", syllabus)).toBeNull();
  });

  it("does not guess between equally good categories", () => {
    const two = [
      { id: "a", name: "Project Part A" },
      { id: "b", name: "Project Part B" },
    ];
    expect(suggestCategory("Final project", "Projects", two)).toBeNull();
  });

  it("prefers the more specific category", () => {
    const cats = [
      { id: "exam", name: "Exam" },
      { id: "final", name: "Final Exam" },
    ];
    expect(suggestCategory("Final Exam", "Exams", cats)).toBe("final");
    expect(suggestCategory("Exam: Respondus Lockdown Required", "Exam", cats)).toBe("exam");
  });
});

describe("sameWork", () => {
  it("matches the same numbered work under different titles", () => {
    expect(sameWork("Assignment 8: Enterprise Systems and APIs", "Assignment #8 - Teachable Machine Reflection")).toBe(
      true,
    );
    expect(sameWork("Exam #1", "OIM2000 Exam #1 - Requires Respondus LockDown Browser")).toBe(true);
    expect(sameWork("Assignment #1: Pre-class survey", "Assignment #1: Pre-Class Survey ")).toBe(true);
  });

  it("keeps different numbers and unmatched work apart", () => {
    expect(sameWork("Exam #2", "OIM2000 Exam #1 - Requires Respondus LockDown Browser")).toBe(false);
    expect(sameWork("Assignment #10: Agentic AI", "Assignment #1: Pre-Class Survey")).toBe(false);
    expect(sameWork("Hackathon (Prep 10/5 and Event 10/7, plus event survey)", "Awarded Hackathon Bonus Points")).toBe(
      false,
    );
  });

  it("matches an unnumbered title whose words all appear", () => {
    expect(sameWork("Roll Call", "Roll Call Attendance")).toBe(true);
  });
});

describe("a bare Assignments category", () => {
  // OIM 2000: the syllabus category is just "Assignments"; Canvas calls its group "Assignment".
  const oim = [
    { id: "asg", name: "Assignments" },
    { id: "e1", name: "Exam #1" },
    { id: "pp", name: "Participation & Professionalism" },
  ];

  it("files numbered assignments and the same-named Canvas group there", () => {
    expect(suggestCategory("Assignment #10: Coding Concepts Coin Toss Game", null, oim)).toBe("asg");
    expect(suggestCategory("Assignment #1: Pre-Class Survey ", "Assignment", oim)).toBe("asg");
    expect(suggestCategory("Day 1 Exercise", "Assignment", oim)).toBe("asg");
  });

  it("leaves unnumbered work from other groups alone", () => {
    expect(
      suggestCategory("Breakout Team In-class Assignment (participation)", "Imported Assignments", oim),
    ).toBeNull();
    expect(suggestCategory("Roll Call Attendance", "Imported Assignments", oim)).toBeNull();
  });
});

describe("the same thing under two names", () => {
  it("treats an acronym as its full title", () => {
    expect(sameWork("Investor Process Review", "IPR")).toBe(true);
    expect(sameWork("IPR", "Investor Process Review")).toBe(true);
    expect(sameWork("Investor Process Review", "Problem Set: Discount Rates")).toBe(false);
  });

  it("matches categories written differently, but not different numbers", () => {
    expect(sameCategory("Investor Process Review", "Investor Process Review (IPR)")).toBe(true);
    expect(sameCategory("Cases", "Case Studies")).toBe(true);
    expect(sameCategory("Exam", "Exam 1")).toBe(false);
    expect(sameCategory("Exam 1", "Exam 2")).toBe(false);
    expect(sameCategory("Admin", "Pre-course Survey")).toBe(false);
  });
});
