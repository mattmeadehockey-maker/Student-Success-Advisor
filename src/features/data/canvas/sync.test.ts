import { and, eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import {
  assignments,
  canvasCourses,
  courses,
  gradeRules,
  notifications,
  gradingCategories,
  reviewItems,
  students,
  syncState,
} from "@/shared/db/schema";
import { courseCodeKey, setCanvasLink, suggestLink } from "./links";
import { resolveReviewItem } from "./review";
import { syncCanvas } from "./sync";

const BASE = "https://school.instructure.com";
const NY = "America/New_York";
const NOW = new Date("2026-12-02T17:00:00Z");

/** A tiny fake Canvas: one course, two groups, two assignments. Mutable per test. */
function fakeCanvas() {
  const state = {
    dueAt: "2026-12-10T04:59:00Z",
    labScore: 18 as number | null,
    secondsLate: 0,
    pointsDeducted: null as number | null,
    stats: null as { min: number; lower_q: number; median: number; upper_q: number; max: number; mean: number } | null,
    status: 200,
  };
  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetchImpl = async (url: string | URL | Request) => {
    const u = new URL(String(url));
    if (state.status !== 200) return json({ errors: [] }, state.status);
    if (u.pathname === "/api/v1/courses") {
      return json([
        {
          id: 501,
          name: "General Chemistry",
          course_code: "CHEM-201-01",
          apply_assignment_group_weights: true,
          term: { name: "Fall 2026", start_at: "2026-08-24T04:00:00Z" },
          enrollments: [{ type: "student", computed_current_score: 88.4 }],
        },
        { id: 777, name: "Advising", course_code: "ADV", enrollments: [{ type: "student" }] },
      ]);
    }
    if (u.pathname === "/api/v1/courses/501/assignment_groups") {
      return json([
        {
          id: 11,
          name: "Labs",
          position: 1,
          group_weight: 40,
          rules: { drop_lowest: 1 },
          assignments: [
            {
              id: 9001,
              name: "Lab 1",
              due_at: "2026-09-04T03:59:00Z",
              points_possible: 20,
              assignment_group_id: 11,
              published: true,
              score_statistics: state.stats,
              submission: {
                score: state.labScore,
                workflow_state: state.labScore == null ? "unsubmitted" : "graded",
                graded_at: "2026-09-06T12:00:00Z",
                submitted_at: "2026-09-03T12:00:00Z",
                seconds_late: state.secondsLate,
                points_deducted: state.pointsDeducted,
              },
            },
          ],
        },
        {
          id: 12,
          name: "Exams",
          position: 2,
          group_weight: 60,
          rules: {},
          assignments: [
            {
              id: 9002,
              name: "Final Exam",
              due_at: state.dueAt,
              points_possible: 100,
              assignment_group_id: 12,
              published: true,
              submission: { workflow_state: "unsubmitted" },
            },
          ],
        },
      ]);
    }
    return json({}, 404);
  };
  return { state, fetch: fetchImpl as typeof fetch };
}

let db: Db;
let studentId: string;
const config = { baseUrl: BASE, token: "tok" };

beforeEach(() => {
  db = openDb(":memory:");
  studentId = db.insert(students).values({ name: "Test", timezone: NY }).returning({ id: students.id }).get().id;
});

const sync = (canvas: ReturnType<typeof fakeCanvas>, now = NOW) =>
  syncCanvas(db, { studentId, timezone: NY, config, fetch: canvas.fetch, now });

describe("course links", () => {
  it("matches course codes loosely", () => {
    expect(courseCodeKey("CHEM-201-01")).toBe("chem201");
    expect(courseCodeKey("Chem 201")).toBe("chem201");
    const local = [
      { id: "a", code: "CHEM 201", canvasCourseId: null },
      { id: "b", code: "BIO 110", canvasCourseId: null },
    ];
    expect(suggestLink({ courseCode: "CHEM-201-01", name: "General Chemistry" }, local)).toBe("a");
    expect(suggestLink({ courseCode: "ADV", name: "Advising" }, local)).toBeNull();
  });
});

describe("syncCanvas", () => {
  it("records Canvas courses and syncs nothing until one is linked", async () => {
    const canvas = fakeCanvas();
    const r = await sync(canvas);
    expect(r).toMatchObject({ ok: true, coursesSynced: 0, unlinked: 2 });
    const seen = db.select().from(canvasCourses).all();
    expect(seen.map((c) => c.courseCode).sort()).toEqual(["ADV", "CHEM-201-01"]);
    expect(seen.find((c) => c.canvasCourseId === "501")?.startDate).toBe("2026-08-24");
    expect(db.select().from(syncState).get()).toMatchObject({ source: "canvas", lastError: null });
  });

  it("creates a course from Canvas, then three-way merges a teacher's change", async () => {
    const canvas = fakeCanvas();
    await sync(canvas);
    const courseId = setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "new" }, now: NOW })!;
    const first = await sync(canvas);
    expect(first).toMatchObject({ ok: true, coursesSynced: 1, added: 4, conflicts: 0, unlinked: 1 }); // 2 categories + 2 assignments

    const course = db.select().from(courses).where(eq(courses.id, courseId)).get()!;
    expect(course).toMatchObject({
      code: "CHEM 201",
      name: "General Chemistry",
      term: "Fall 2026",
      termStartDate: "2026-08-24",
      canvasCurrentScore: 88.4,
    });
    const cats = db.select().from(gradingCategories).where(eq(gradingCategories.courseId, courseId)).all();
    expect(cats.map((c) => [c.name, c.weight, c.dropLowest])).toEqual([
      ["Labs", 40, 1],
      ["Exams", 60, 0],
    ]);
    const lab = db.select().from(assignments).where(eq(assignments.canvasAssignmentId, "9001")).get()!;
    expect(lab).toMatchObject({ score: 18, status: "graded", categoryId: cats[0].id, source: "canvas" });

    // Student edits the final's date locally; teacher moves it on Canvas too → review.
    const final = db.select().from(assignments).where(eq(assignments.canvasAssignmentId, "9002")).get()!;
    db.update(assignments)
      .set({ dueAt: new Date("2026-12-09T04:59:00Z") })
      .where(eq(assignments.id, final.id))
      .run();
    canvas.state.dueAt = "2026-12-12T04:59:00Z";
    const second = await sync(canvas);
    expect(second.conflicts).toBe(1);
    const open = db.select().from(reviewItems).where(isNull(reviewItems.resolvedAt)).all();
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ kind: "due", targetKey: `assignment:${final.id}:due` });

    // Syncing again doesn't duplicate the item.
    await sync(canvas);
    expect(db.select().from(reviewItems).where(isNull(reviewItems.resolvedAt)).all()).toHaveLength(1);

    // Take Canvas's date: applied, resolved, and not raised again.
    expect(resolveReviewItem(db, { studentId, reviewId: open[0].id, choice: "canvas", now: NOW })).toBe(true);
    expect(db.select().from(assignments).where(eq(assignments.id, final.id)).get()!.dueAt?.toISOString()).toBe(
      "2026-12-12T04:59:00.000Z",
    );
    const third = await sync(canvas);
    expect(third.conflicts).toBe(0);
    expect(db.select().from(reviewItems).where(isNull(reviewItems.resolvedAt)).all()).toHaveLength(0);

    // Only Canvas changed the lab score → taken without asking.
    canvas.state.labScore = 19;
    await sync(canvas);
    expect(db.select().from(assignments).where(eq(assignments.id, lab.id)).get()!.score).toBe(19);
  });

  it("never changes the student's display name, and still matches on the official code", async () => {
    const canvas = fakeCanvas();
    await sync(canvas);
    const courseId = setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "new" }, now: NOW })!;
    db.update(courses).set({ displayName: "Gen Chem" }).where(eq(courses.id, courseId)).run();
    const official = db.select().from(courses).where(eq(courses.id, courseId)).get()!;

    // Canvas changes: a new due date and score. Sync again, then unlink and link again by choice.
    canvas.state.dueAt = "2026-12-12T04:59:00Z";
    canvas.state.labScore = 15;
    await sync(canvas);
    setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "course", courseId }, now: NOW });
    await sync(canvas);

    const after = db.select().from(courses).where(eq(courses.id, courseId)).get()!;
    expect(after.displayName).toBe("Gen Chem");
    expect(after.code).toBe(official.code);
    expect(after.name).toBe(official.name);
    expect(after.canvasCourseId).toBe("501"); // still linked by Canvas's id, not by any name
  });

  it("stores Canvas's submission time, lateness and class statistics, and refreshes them without review", async () => {
    const canvas = fakeCanvas();
    canvas.state.stats = { min: 10, lower_q: 15, median: 17, upper_q: 19, max: 20, mean: 16.5 };
    await sync(canvas);
    setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "new" }, now: NOW });
    await sync(canvas);
    const lab = () => db.select().from(assignments).where(eq(assignments.canvasAssignmentId, "9001")).get()!;
    expect(lab()).toMatchObject({
      secondsLate: 0,
      pointsDeducted: null,
      classMin: 10,
      classQ1: 15,
      classMedian: 17,
      classQ3: 19,
      classMax: 20,
      classMean: 16.5,
    });
    expect(lab().submittedAt?.toISOString()).toBe("2026-09-03T12:00:00.000Z");
    // No class statistics and no submission yet on the exam.
    const exam = db.select().from(assignments).where(eq(assignments.canvasAssignmentId, "9002")).get()!;
    expect(exam).toMatchObject({ submittedAt: null, classMedian: null, secondsLate: null });

    // Canvas changes these: copied, with nothing for the student to review.
    canvas.state.secondsLate = 7200;
    canvas.state.pointsDeducted = 2;
    canvas.state.stats = { min: 10, lower_q: 15, median: 18, upper_q: 19, max: 20, mean: 16.9 };
    const again = await sync(canvas);
    expect(again.conflicts).toBe(0);
    expect(lab()).toMatchObject({ secondsLate: 7200, pointsDeducted: 2, classMedian: 18, classMean: 16.9 });
    expect(db.select().from(reviewItems).where(isNull(reviewItems.resolvedAt)).all()).toHaveLength(0);
  });

  it("keeps the student's value when they choose theirs", async () => {
    const canvas = fakeCanvas();
    await sync(canvas);
    setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "new" }, now: NOW });
    await sync(canvas);
    const lab = db.select().from(assignments).where(eq(assignments.canvasAssignmentId, "9001")).get()!;
    db.update(assignments).set({ score: 20 }).where(eq(assignments.id, lab.id)).run();
    canvas.state.labScore = 17;
    await sync(canvas);
    const item = db
      .select()
      .from(reviewItems)
      .where(and(eq(reviewItems.kind, "score"), isNull(reviewItems.resolvedAt)))
      .get()!;
    expect(resolveReviewItem(db, { studentId, reviewId: item.id, choice: "mine", now: NOW })).toBe(true);
    expect(db.select().from(assignments).where(eq(assignments.id, lab.id)).get()!.score).toBe(20);
    expect((await sync(canvas)).conflicts).toBe(0);
    // Wrong choice for the kind is refused.
    expect(resolveReviewItem(db, { studentId, reviewId: item.id, choice: "delete" })).toBe(false);
  });

  it("links an existing course by choice and unlinks cleanly", async () => {
    const canvas = fakeCanvas();
    await sync(canvas);
    const localId = db
      .insert(courses)
      .values({ studentId, name: "Chem", code: "CHEM 201", term: "Fall 2026", termStartDate: "2026-08-24" })
      .returning({ id: courses.id })
      .get().id;
    db.insert(assignments)
      .values({ courseId: localId, title: "Final exam", pointsPossible: 100, source: "syllabus" })
      .run();
    expect(setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "course", courseId: localId } })).toBe(
      localId,
    );
    const r = await sync(canvas);
    expect(r.added).toBe(3); // 2 categories + Lab 1; the final was matched by title
    expect(db.select().from(assignments).where(eq(assignments.courseId, localId)).all()).toHaveLength(2);
    expect(db.select().from(gradeRules).all()).toHaveLength(0);

    setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "ignore" } });
    expect(db.select().from(courses).where(eq(courses.id, localId)).get()!.canvasCourseId).toBeNull();
    expect((await sync(canvas)).unlinked).toBe(1); // ADV only; 501 is ignored
  });

  it("records a safe error when Canvas refuses the token", async () => {
    const canvas = fakeCanvas();
    canvas.state.status = 401;
    const r = await sync(canvas);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/Canvas key/i);
    expect(r.errors[0]).not.toContain('tok"');
    expect(db.select().from(syncState).get()).toMatchObject({ lastSyncedAt: null, lastError: r.errors[0] });
  });
});

describe("score-posted notifications from a sync", () => {
  it("leaves one for a newly posted score, not for the first import, and respects a turned-off kind", async () => {
    const canvas = fakeCanvas();
    canvas.state.labScore = null;
    await sync(canvas);
    setCanvasLink(db, { studentId, canvasCourseId: "501", target: { kind: "new" }, now: NOW });
    await sync(canvas);
    expect(db.select().from(notifications).all()).toHaveLength(0);

    canvas.state.labScore = 18;
    await sync(canvas);
    const saved = db.select().from(notifications).all();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: "grade" });
    expect(saved[0].title).toMatch(/^Lab 1 posted: 90\.00%\. CHEM 201 now stands at 90\.00% \(A-\)\.$/);

    await sync(canvas); // nothing new
    expect(db.select().from(notifications).all()).toHaveLength(1);

    db.update(students)
      .set({ notificationsOff: ["grade"] })
      .where(eq(students.id, studentId))
      .run();
    canvas.state.labScore = null;
    await sync(canvas);
    canvas.state.labScore = 17;
    await sync(canvas);
    expect(db.select().from(notifications).all()).toHaveLength(1);
  });
});
