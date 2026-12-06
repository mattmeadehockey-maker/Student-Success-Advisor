import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { assignments, courses, gradingCategories, students, subtaskPlans, tasks } from "@/shared/db/schema";
import type { MessagesClient } from "@/features/courses/syllabus/extract";
import { refineWithClaude } from "./refine";
import { replan } from "./replan";
import { SubtaskSuggestionError } from "./suggest";

const NOW = new Date("2026-12-02T17:00:00Z"); // Wed noon in New York
const at = (iso: string) => new Date(iso);

let db: Db;
let studentId: string;
let ids: { exam: string; hw: string; quiz: string };

beforeEach(() => {
  db = openDb(":memory:");
  studentId = db
    .insert(students)
    .values({ name: "T", timezone: "America/New_York", dailyHoursCap: 3 })
    .returning()
    .get().id;
  const courseId = db
    .insert(courses)
    .values({
      studentId,
      name: "Chemistry",
      code: "CHEM 201",
      term: "Fall 2026",
      termStartDate: "2026-08-24",
      targetGrade: "B+",
    })
    .returning()
    .get().id;
  const [exams, hw] = db
    .insert(gradingCategories)
    .values([
      { courseId, name: "Exams", weight: 60, position: 0 },
      { courseId, name: "Homework", weight: 40, position: 1 },
    ])
    .returning()
    .all();
  const add = (v: Partial<typeof assignments.$inferInsert> & { title: string }) =>
    db
      .insert(assignments)
      .values({ courseId, pointsPossible: 100, ...v })
      .returning()
      .get().id;
  add({ title: "Exam 1", categoryId: exams.id, dueAt: at("2026-10-01T14:00:00Z"), score: 80, status: "graded" });
  add({
    title: "HW 1",
    categoryId: hw.id,
    dueAt: at("2026-10-01T04:59:00Z"),
    score: 90,
    status: "graded",
    pointsPossible: 10,
  });
  ids = {
    exam: add({ title: "Exam 2", categoryId: exams.id, dueAt: at("2026-12-09T15:00:00Z"), estimatedHours: 5 }), // next Wed
    hw: add({
      title: "HW 9",
      categoryId: hw.id,
      dueAt: at("2026-12-04T04:59:00Z"),
      pointsPossible: 10,
      estimatedHours: 1.5,
    }), // Thu night
    quiz: add({ title: "Quiz 4", categoryId: hw.id, dueAt: at("2027-01-20T15:00:00Z"), pointsPossible: 100 }), // beyond horizon; keeps HW 9 small (~3% of grade)
  };
});

const taskRows = () => db.select().from(tasks).orderBy(asc(tasks.scheduledFor), asc(tasks.planStep)).all();
const summary = () => taskRows().map((t) => [t.title, t.scheduledFor, t.estimatedMinutes, t.done]);

describe("replan", () => {
  it("plans template steps backward from due dates and is stable on rerun", () => {
    const first = replan(db, studentId, NOW);
    expect(first.inserted).toBe(4);
    expect(summary()).toEqual([
      ["HW 9", "2026-12-02", 90, false], // small: the day before Thursday's due date = today
      ["Review notes", "2026-12-04", 90, false], // D-5 from Wed 12-09
      ["Practice problems", "2026-12-06", 120, false],
      ["Practice exam", "2026-12-08", 90, false],
    ]);
    const before = taskRows().map((t) => t.id);
    expect(replan(db, studentId, NOW)).toMatchObject({ inserted: 0, updated: 0, deleted: 0 });
    expect(taskRows().map((t) => t.id)).toEqual(before);
  });

  it("keeps done steps, counts them toward the cap and rolls unfinished work forward the next day", () => {
    replan(db, studentId, NOW);
    const hwTask = taskRows().find((t) => t.title === "HW 9")!;
    // Next day, HW 9 wasn't done: it rolls to Thursday (its due day).
    const thursday = new Date("2026-12-03T14:00:00Z");
    expect(replan(db, studentId, thursday).updated).toBe(1);
    expect(db.select().from(tasks).where(eq(tasks.id, hwTask.id)).get()!.scheduledFor).toBe("2026-12-03");

    db.update(tasks).set({ done: true }).where(eq(tasks.id, hwTask.id)).run();
    replan(db, studentId, thursday);
    expect(db.select().from(tasks).where(eq(tasks.id, hwTask.id)).get()).toMatchObject({
      done: true,
      scheduledFor: "2026-12-03",
    });
  });

  it("removes open tasks once the item is graded", () => {
    replan(db, studentId, NOW);
    db.update(assignments).set({ status: "graded", score: 9 }).where(eq(assignments.id, ids.hw)).run();
    expect(replan(db, studentId, NOW).deleted).toBe(1);
    expect(taskRows().some((t) => t.assignmentId === ids.hw)).toBe(false);
  });

  it("fits a tight week under the cap by starting big items earlier", () => {
    db.update(students).set({ dailyHoursCap: 1.5 }).where(eq(students.id, studentId)).run();
    const r = replan(db, studentId, NOW);
    expect(r.days.every((d) => !d.overCap)).toBe(true);
    const exam = taskRows().filter((t) => t.assignmentId === ids.exam);
    expect(exam.reduce((m, t) => m + t.estimatedMinutes, 0)).toBe(300);
    expect(exam.every((t) => t.estimatedMinutes <= 90 && t.scheduledFor <= "2026-12-08")).toBe(true);
  });

  it("splits steps longer than the cap and plans only what's left of a split step", () => {
    db.update(students).set({ dailyHoursCap: 1 }).where(eq(students.id, studentId)).run();
    replan(db, studentId, NOW);
    expect(taskRows().every((t) => t.estimatedMinutes <= 60)).toBe(true);
    const hw = taskRows().filter((t) => t.assignmentId === ids.hw);
    expect(hw.map((t) => [t.planStep, t.title, t.estimatedMinutes])).toEqual([
      ["do.1", "HW 9 (1 of 2)", 45],
      ["do.2", "HW 9 (2 of 2)", 45],
    ]);

    // Part 1 done, then the cap goes up: only the remaining 45 minutes are planned.
    db.update(tasks).set({ done: true }).where(eq(tasks.id, hw[0].id)).run();
    db.update(students).set({ dailyHoursCap: 3 }).where(eq(students.id, studentId)).run();
    replan(db, studentId, NOW);
    expect(
      taskRows()
        .filter((t) => t.assignmentId === ids.hw && !t.done)
        .map((t) => [t.planStep, t.title, t.estimatedMinutes]),
    ).toEqual([["do.2", "HW 9 (2 of 2)", 45]]);
  });
});

describe("refineWithClaude", () => {
  function stub(parsed: unknown) {
    const parse = vi.fn().mockResolvedValue({ stop_reason: "end_turn", parsed_output: parsed });
    return { client: { messages: { parse } } as unknown as MessagesClient, parse };
  }

  it("asks once for big unstarted items, stores the steps and replans with them", async () => {
    replan(db, studentId, NOW);
    const { client, parse } = stub({
      items: [
        {
          ref: "i1",
          steps: [
            { title: "Redo chapter 7 problem sets", daysBeforeDue: 4, minutes: 120 },
            { title: "Timed practice exam", daysBeforeDue: 1, minutes: 90 },
          ],
        },
      ],
    });
    const r = await refineWithClaude(db, studentId, { client, model: "test-model" }, NOW);
    expect(r).toEqual({ asked: 1, stored: 1 });

    const [params] = parse.mock.calls[0];
    expect(params.model).toBe("test-model");
    expect(params.messages[0].content).toContain("item: Exam 2 (Exams)");
    expect(params.messages[0].content).not.toContain(ids.exam); // our ids stay local

    expect(db.select().from(subtaskPlans).all()).toHaveLength(1);
    const examTasks = taskRows().filter((t) => t.assignmentId === ids.exam);
    expect(examTasks.map((t) => [t.planStep, t.title, t.scheduledFor])).toEqual([
      ["c0", "Redo chapter 7 problem sets", "2026-12-05"],
      ["c1", "Timed practice exam", "2026-12-08"],
    ]);

    // Nothing left to ask.
    expect(await refineWithClaude(db, studentId, { client, model: "test-model" }, NOW)).toEqual({
      asked: 0,
      stored: 0,
    });
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("leaves items the student already started on their template", async () => {
    replan(db, studentId, NOW);
    db.update(tasks).set({ done: true }).where(eq(tasks.planStep, "t0")).run();
    const { client, parse } = stub({ items: [] });
    expect(await refineWithClaude(db, studentId, { client, model: "m" }, NOW)).toEqual({ asked: 0, stored: 0 });
    expect(parse).not.toHaveBeenCalled();
  });

  it("surfaces API failures as safe errors and keeps the template plan", async () => {
    replan(db, studentId, NOW);
    const parse = vi.fn().mockRejectedValue(new Error("boom"));
    const client = { messages: { parse } } as unknown as MessagesClient;
    await expect(refineWithClaude(db, studentId, { client, model: "m" }, NOW)).rejects.toBeInstanceOf(
      SubtaskSuggestionError,
    );
    expect(
      taskRows()
        .filter((t) => t.assignmentId === ids.exam)
        .map((t) => t.planStep),
    ).toEqual(["t0", "t1", "t2"]);
  });
});
