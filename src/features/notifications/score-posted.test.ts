import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { assignments, gradingCategories, notifications, students, courses } from "@/shared/db/schema";
import { courseSnapshot, scorePostedNotification } from "./score-posted";
import { listNotifications, saveEventNotification, syncNotifications, EVENT_LIFETIME_MS } from "./store";

const AT = new Date("2026-12-02T17:00:00Z");
let db: Db;
let studentId: string;
let courseId: string;
let quiz1: string;
let quiz2: string;
let quiz3: string;

beforeEach(() => {
  db = openDb(":memory:");
  studentId = db.insert(students).values({ name: "T" }).returning({ id: students.id }).get().id;
  courseId = db
    .insert(courses)
    .values({
      studentId,
      code: "COMM 1000",
      name: "Comm",
      term: "Fall",
      termStartDate: "2026-09-01",
      gradingMode: "weighted",
    })
    .returning({ id: courses.id })
    .get().id;
  const cat = db
    .insert(gradingCategories)
    .values({ courseId, name: "Quizzes", weight: 100, position: 1 })
    .returning({ id: gradingCategories.id })
    .get().id;
  const mk = (title: string, score: number | null) =>
    db
      .insert(assignments)
      .values({
        courseId,
        categoryId: cat,
        title,
        pointsPossible: 100,
        score,
        status: score === null ? "upcoming" : "graded",
        source: "manual",
      })
      .returning({ id: assignments.id })
      .get().id;
  mk("Quiz 0", 90);
  quiz1 = mk("Quiz 1", 92);
  quiz2 = mk("Quiz 4", null);
  quiz3 = mk("Quiz 5", null);
});

const post = (id: string, score: number) =>
  db.update(assignments).set({ score, status: "graded" }).where(eq(assignments.id, id)).run();

describe("scorePostedNotification", () => {
  it("says which score posted and how the course moved", () => {
    const before = courseSnapshot(db, courseId);
    post(quiz2, 88);
    const n = scorePostedNotification(before, courseSnapshot(db, courseId), AT)!;
    expect(n.kind).toBe("grade");
    expect(n.title).toBe("Quiz 4 posted: 88.00%. COMM 1000 moved from 91.00% to 90.00% (A-).");
    expect(n.href).toBe(`/courses/${courseId}`);
    expect(n.key).toBe(`score:${courseId}:${AT.getTime()}`);
  });

  it("makes one notification for several scores, and says when the grade did not move", () => {
    const before = courseSnapshot(db, courseId);
    post(quiz2, 91);
    post(quiz3, 91);
    expect(scorePostedNotification(before, courseSnapshot(db, courseId), AT)!.title).toBe(
      "2 scores posted. COMM 1000 stayed at 91.00% (A-).",
    );
  });

  it("is silent when no score is new, and on the first import", () => {
    const before = courseSnapshot(db, courseId);
    expect(scorePostedNotification(before, courseSnapshot(db, courseId), AT)).toBeNull();
    db.update(assignments).set({ score: 70 }).where(eq(assignments.id, quiz1)).run(); // changed, not new
    expect(scorePostedNotification(before, courseSnapshot(db, courseId), AT)).toBeNull();
    const empty = { ...before!, itemCount: 0, scored: new Map() };
    expect(scorePostedNotification(empty, courseSnapshot(db, courseId), AT)).toBeNull();
    expect(scorePostedNotification(null, before, AT)).toBeNull();
  });
});

describe("saved score notifications", () => {
  it("stay when a later pass does not list them, then fade after two weeks", () => {
    const before = courseSnapshot(db, courseId);
    post(quiz2, 88);
    saveEventNotification(db, studentId, scorePostedNotification(before, courseSnapshot(db, courseId), AT)!, AT);
    syncNotifications(db, studentId, [], new Date(AT.getTime() + 60_000));
    expect(listNotifications(db, studentId)).toHaveLength(1);
    syncNotifications(db, studentId, [], new Date(AT.getTime() + EVENT_LIFETIME_MS + 60_000));
    expect(listNotifications(db, studentId)).toHaveLength(0);
    expect(db.select().from(notifications).all()).toHaveLength(1);
  });
});
