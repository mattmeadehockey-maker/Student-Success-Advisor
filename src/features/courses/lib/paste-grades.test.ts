import { describe, expect, it } from "vitest";
import { parseGradesPaste, planPaste, type LocalItem } from "./paste-grades";

const TABS = [
  "Name\tDue\tSubmitted\tStatus\tScore\tOut of",
  "Quiz 3\tDec 5 by 11:59pm\tDec 4 at 3:22pm\t\t18\t20",
  "Lab Report 2\tDec 9 by 5pm\t\t\t-\t50",
  "Problem Set 4\tNov 30 by 11:59pm\tNov 30 at 9:00pm\tLate\t8.5\t10",
  "Midterm Exam\tNov 12\t\t\tEX\t100",
  "Total\t\t\t\t88.2%\t",
].join("\n");

describe("parseGradesPaste", () => {
  it("reads tab-separated rows and skips the header and the total", () => {
    const { rows, skipped } = parseGradesPaste(TABS);
    expect(skipped).toBe(0);
    expect(rows).toEqual([
      { title: "Quiz 3", score: 18, points: 20, excused: false },
      { title: "Lab Report 2", score: null, points: 50, excused: false },
      { title: "Problem Set 4", score: 8.5, points: 10, excused: false },
      { title: "Midterm Exam", score: null, points: 100, excused: true },
    ]);
  });

  it("reads 'score / points' in one cell and on one line", () => {
    const { rows } = parseGradesPaste("Quiz 3\tDec 5\t18 / 20\nHomework 1: 9 out of 10\nReading 2  7.5 / 8");
    expect(rows.map((r) => [r.title, r.score, r.points])).toEqual([
      ["Quiz 3", 18, 20],
      ["Homework 1", 9, 10],
      ["Reading 2", 7.5, 8],
    ]);
  });

  it("reads the stacked layout, one cell per line", () => {
    const text = ["Quiz 3", "Dec 5 by 11:59pm", "Late", "18", "20", "Lab 1", "-", "30"].join("\n");
    const { rows } = parseGradesPaste(text);
    expect(rows).toEqual([
      { title: "Quiz 3", score: 18, points: 20, excused: false },
      { title: "Lab 1", score: null, points: 30, excused: false },
    ]);
  });

  it("ignores page text around the table and a CRLF paste", () => {
    const text = "Grades for Sam\r\nArrange By\r\n" + TABS.replace(/\n/g, "\r\n") + "\r\nPrint Grades";
    expect(parseGradesPaste(text).rows).toHaveLength(4);
  });

  it("returns nothing for text that has no scores", () => {
    expect(parseGradesPaste("hello there\nthis is not a grade page")).toEqual({ rows: [], skipped: 0 });
    expect(parseGradesPaste("")).toEqual({ rows: [], skipped: 0 });
  });

  it("counts a tab row it can't read instead of guessing", () => {
    const { rows, skipped } = parseGradesPaste("Quiz 3\t12\t7\t3");
    expect(rows).toHaveLength(1);
    expect(skipped).toBe(0);
    const bad = parseGradesPaste("Weird thing\tabc 12 def\tfoo");
    expect(bad.rows).toHaveLength(0);
    expect(bad.skipped).toBe(1);
  });
});

const local = (id: string, title: string, points: number, score: number | null = null): LocalItem => ({
  id,
  title,
  pointsPossible: points,
  score,
});
const cats = [
  { id: "c-quiz", name: "Quizzes" },
  { id: "c-lab", name: "Labs" },
];

describe("planPaste", () => {
  const rows = parseGradesPaste(TABS).rows;

  it("fills empty scores on matching assignments and ticks them", () => {
    const plan = planPaste(rows, [local("a1", "Quiz 3", 20), local("a2", "Problem Set 4", 10)], cats);
    const quiz = plan.find((p) => p.title === "Quiz 3");
    expect(quiz).toMatchObject({ kind: "fill", assignmentId: "a1", score: 18, defaultOn: true });
    expect(plan.find((p) => p.title === "Problem Set 4")).toMatchObject({ kind: "fill", score: 8.5 });
  });

  it("matches ignoring case and punctuation, and a title that holds the other as whole words", () => {
    const plan = planPaste(
      [
        { title: "quiz 3!", score: 18, points: 20, excused: false },
        { title: "Lab Report 2", score: 40, points: 50, excused: false },
      ],
      [local("a1", "Quiz 3", 20), local("a2", "Lab Report 2 (draft)", 50)],
      cats,
    );
    expect(plan[0].assignmentId).toBe("a1");
    expect(plan[1].assignmentId).toBe("a2");
  });

  it("never matches Quiz 1 to Quiz 10", () => {
    const plan = planPaste(
      [{ title: "Quiz 1", score: 5, points: 10, excused: false }],
      [local("a", "Quiz 10", 10)],
      cats,
    );
    expect(plan[0].kind).toBe("new");
    expect(plan[0].assignmentId).toBeNull();
  });

  it("leaves a different existing score unticked and an equal one as same", () => {
    const plan = planPaste(rows, [local("a1", "Quiz 3", 20, 17), local("a2", "Problem Set 4", 10, 8.5)], cats);
    expect(plan.find((p) => p.title === "Quiz 3")).toMatchObject({ kind: "change", oldScore: 17, defaultOn: false });
    expect(plan.find((p) => p.title === "Problem Set 4")).toMatchObject({ kind: "same", defaultOn: false });
  });

  it("flags different points instead of scoring against the wrong total", () => {
    const plan = planPaste(rows, [local("a1", "Quiz 3", 25)], cats);
    expect(plan.find((p) => p.title === "Quiz 3")).toMatchObject({ kind: "points", oldPoints: 25, defaultOn: false });
  });

  it("adds graded work that isn't in the course, files it, and does not add ungraded work", () => {
    const plan = planPaste(rows, [], cats);
    const quiz = plan.find((p) => p.title === "Quiz 3");
    expect(quiz).toMatchObject({ kind: "new", defaultOn: true, points: 20 });
    const lab = plan.find((p) => p.title === "Lab Report 2");
    expect(lab).toMatchObject({ kind: "new", defaultOn: false });
  });

  it("skips group totals and keys repeated titles apart", () => {
    const plan = planPaste(
      [
        { title: "Quizzes", score: 90, points: 100, excused: false },
        { title: "Homework", score: 5, points: 10, excused: false },
        { title: "Homework", score: 6, points: 10, excused: false },
      ],
      [local("h1", "Homework", 10), local("h2", "Homework", 10)],
      cats,
    );
    expect(plan).toHaveLength(2);
    expect(plan.map((p) => p.assignmentId)).toEqual(["h1", "h2"]);
    expect(new Set(plan.map((p) => p.key)).size).toBe(2);
  });

  it("matches an assignment that shares its name with a category", () => {
    const plan = planPaste(
      [{ title: "Final Exam", score: 150, points: 200, excused: false }],
      [local("f", "Final Exam", 200)],
      [{ id: "c-final", name: "Final Exam" }],
    );
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ kind: "fill", assignmentId: "f" });
  });

  it("marks excused work", () => {
    const plan = planPaste(rows, [local("m", "Midterm Exam", 100)], cats);
    expect(plan.find((p) => p.title === "Midterm Exam")).toMatchObject({ kind: "excused", assignmentId: "m" });
  });
});

describe("titles that start like a heading", () => {
  it("keeps 'Assignment 3', but still skips the lone 'Assignments' group heading and the Total row", () => {
    const parsed = parseGradesPaste("Assignments\nAssignment 3\t18\t20\nTotal\t85%\nTotal Eclipse Essay\t9\t10");
    expect(parsed.rows.map((r) => r.title)).toEqual(["Assignment 3", "Total Eclipse Essay"]);
  });
});
