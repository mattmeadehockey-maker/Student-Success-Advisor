import { describe, expect, it } from "vitest";
import { reconcileCourse, type LocalCourse, type RemoteCourse } from "./reconcile";

const NOW = new Date("2026-12-03T15:00:00Z");
const opts = { timezone: "America/New_York", now: NOW };

// A course whose syllabus decided the categories; Canvas's own groups are different.
const local = (syllabusGoverned: boolean): LocalCourse => ({
  id: "course",
  gradingMode: "weighted",
  syllabusGoverned,
  categories: [
    { id: "hw", name: "Homework Assignments", weight: 20, dropLowest: 2, canvasGroupId: null, canvasSnapshot: null },
    { id: "exam1", name: "Exam 1", weight: 20, dropLowest: 0, canvasGroupId: null, canvasSnapshot: null },
    // Canvas's group, emptied by the syllabus and carrying no weight.
    {
      id: "cv-hw",
      name: "Homework",
      weight: 0,
      dropLowest: 0,
      canvasGroupId: "g1",
      canvasSnapshot: { weight: 0, dropLowest: 0 },
    },
  ],
  assignments: [],
  ruleDescriptions: [],
});

const remote: RemoteCourse = {
  source: "api",
  weighted: false,
  groups: [
    { canvasId: "g1", name: "Homework", position: 1, weight: 0, dropLowest: 0, dropHighest: 0 },
    { canvasId: "g2", name: "Exams", position: 2, weight: 0, dropLowest: 0, dropHighest: 0 },
    { canvasId: "g3", name: "Quizzes", position: 3, weight: 0, dropLowest: 0, dropHighest: 0 },
  ],
  assignments: [
    {
      canvasId: "a1",
      title: "Homework: Trees",
      groupCanvasId: "g1",
      dueAt: null,
      pointsPossible: 20,
      grade: { score: 18, status: "graded", gradedAt: null },
      neverDrop: false,
    },
    {
      canvasId: "a2",
      title: "Exam 1",
      groupCanvasId: "g2",
      dueAt: null,
      pointsPossible: 200,
      grade: { score: 186, status: "graded", gradedAt: null },
      neverDrop: false,
    },
    {
      canvasId: "a3",
      title: "Quiz 2",
      groupCanvasId: "g3",
      dueAt: null,
      pointsPossible: 0,
      grade: null,
      neverDrop: false,
    },
  ],
  currentScore: 94.5,
  skipped: 0,
};

describe("reconcile for a course a syllabus governs", () => {
  it("files new Canvas work into the syllabus's categories and adds no Canvas groups", () => {
    const plan = reconcileCourse(local(true), remote, opts);
    expect(plan.categoryInserts).toEqual([]);
    expect(plan.categoryUpdates).toEqual([]);
    const byTitle = Object.fromEntries(plan.assignmentInserts.map((a) => [a.title, a]));
    expect(byTitle["Homework: Trees"]).toMatchObject({ categoryId: "hw", score: 18, status: "graded" });
    expect(byTitle["Exam 1"]).toMatchObject({ categoryId: "exam1", score: 186 });
    expect(byTitle["Quiz 2"].categoryId).toBeNull(); // no syllabus category fits
    expect(plan.course.canvasCurrentScore).toBe(94.5); // still kept for comparison
  });

  it("still lets Canvas create its own groups when no syllabus governs the course", () => {
    const plan = reconcileCourse(local(false), remote, opts);
    expect(plan.categoryInserts.map((c) => c.name)).toEqual(["Exams", "Quizzes"]);
    const trees = plan.assignmentInserts.find((a) => a.title === "Homework: Trees")!;
    expect(trees.categoryId).toBe("cv-hw");
  });
});
