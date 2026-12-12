import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { assignments, students } from "@/shared/db/schema";
import { addManualCourse, onboardingSummary } from "./onboarding";
import { coursesWithScores, firstCourseWithoutScores } from "./needs-scores";

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A" }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  return { db, a, b };
}

describe("coursesWithScores", () => {
  it("lists only the student's own courses that have a score, and ignores empty ones", () => {
    const { db, a, b } = setup();
    const chem = addManualCourse(db, a, { name: "Chem", code: "CHEM 201", credits: 4 });
    const hist = addManualCourse(db, a, { name: "History", code: "HIST 115", credits: 3 });
    const other = addManualCourse(db, b, { name: "Other", code: "O 1", credits: 3 });
    db.insert(assignments).values({ courseId: chem, title: "Quiz 1", pointsPossible: 10, score: 7.5 }).run();
    db.insert(assignments).values({ courseId: hist, title: "Essay", pointsPossible: 10, score: null }).run();
    db.insert(assignments).values({ courseId: other, title: "Quiz", pointsPossible: 10, score: 9 }).run();
    expect([...coursesWithScores(db, a)]).toEqual([chem]);
    expect(onboardingSummary(db, a).courses.map((c) => [c.code, c.scored])).toEqual([
      ["CHEM 201", true],
      ["HIST 115", false],
    ]);
  });

  it("counts a score of zero as a score", () => {
    const { db, a } = setup();
    const c = addManualCourse(db, a, { name: "Chem", code: "CHEM 201", credits: 4 });
    db.insert(assignments).values({ courseId: c, title: "Quiz 1", pointsPossible: 10, score: 0 }).run();
    expect(coursesWithScores(db, a).has(c)).toBe(true);
  });
});

describe("firstCourseWithoutScores", () => {
  it("is null with no courses, and null once any course has a score", () => {
    const { db, a } = setup();
    expect(firstCourseWithoutScores(db, a)).toBeNull();
    const c1 = addManualCourse(db, a, { name: "Chem", code: "CHEM 201", credits: 4 });
    addManualCourse(db, a, { name: "History", code: "HIST 115", credits: 3 });
    expect(firstCourseWithoutScores(db, a)).toEqual({ id: c1, code: "CHEM 201" });
    db.insert(assignments).values({ courseId: c1, title: "Quiz 1", pointsPossible: 10, score: 8 }).run();
    expect(firstCourseWithoutScores(db, a)).toBeNull();
  });
});
