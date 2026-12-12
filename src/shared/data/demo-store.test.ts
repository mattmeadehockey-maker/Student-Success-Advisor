import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, courses, students } from "@/shared/db/schema";
import { DEMO_STUDENT_NAME, buildSeedData } from "@/shared/db/seed-data";
import { writeSeed } from "@/shared/db/seed-write";
import {
  VISITOR_DEMO_MAX_AGE_MS,
  createEmptyVisitorDemo,
  createVisitorDemo,
  deleteStaleVisitorDemos,
  findDemoStudentRow,
  isVisitorDemo,
} from "./demo-store";

let db: Db;
beforeEach(() => {
  db = openDb(":memory:");
});

const HOUR = 60 * 60_000;

function realStudent(name: string): string {
  const s = db.insert(students).values({ name }).returning().get();
  db.insert(accounts)
    .values({
      studentId: s.id,
      username: name.toLowerCase(),
      email: `${name.toLowerCase()}@example.com`,
      passwordHash: "x",
    })
    .run();
  return s.id;
}

describe("visitor demos", () => {
  it("seeds a marked demo student with courses, and leaves every other student alone", () => {
    const real = realStudent("Real");
    const id = createVisitorDemo(db, "America/Chicago");
    const demo = findDemoStudentRow(db, id)!;
    expect(demo.name).toBe(DEMO_STUDENT_NAME);
    expect(demo.timezone).toBe("America/Chicago");
    expect(isVisitorDemo(demo)).toBe(true);
    expect(db.select().from(courses).where(eq(courses.studentId, id)).all().length).toBeGreaterThan(0);
    expect(findDemoStudentRow(db, real)).toBeUndefined(); // a real student is never a demo
  });

  it("a second visitor gets their own demo and the first is untouched", () => {
    const a = createVisitorDemo(db, "America/New_York");
    const b = createVisitorDemo(db, "America/New_York");
    expect(a).not.toBe(b);
    expect(findDemoStudentRow(db, a)).toBeDefined();
    expect(db.select().from(courses).where(eq(courses.studentId, a)).all().length).toBeGreaterThan(0);
  });

  it("the admin's own demo (no visitor mark) is not a visitor demo", () => {
    const id = writeSeed(db, buildSeedData());
    expect(isVisitorDemo(findDemoStudentRow(db, id)!)).toBe(false);
  });
});

describe("deleteStaleVisitorDemos", () => {
  it("removes visitor demos older than a day with their courses, and keeps younger ones", () => {
    const old = createVisitorDemo(db, "America/New_York");
    const fresh = createVisitorDemo(db, "America/New_York");
    const now = new Date();
    db.update(students)
      .set({ createdAt: new Date(now.getTime() - VISITOR_DEMO_MAX_AGE_MS - HOUR) })
      .where(eq(students.id, old))
      .run();
    db.update(students)
      .set({ createdAt: new Date(now.getTime() - 2 * HOUR) })
      .where(eq(students.id, fresh))
      .run();

    expect(deleteStaleVisitorDemos(db, now)).toBe(1);
    expect(findDemoStudentRow(db, old)).toBeUndefined();
    expect(db.select().from(courses).where(eq(courses.studentId, old)).all()).toHaveLength(0);
    expect(findDemoStudentRow(db, fresh)).toBeDefined();
  });

  it("removes a whole campus worth of old demos in one pass", () => {
    const ids = Array.from({ length: 60 }, () => createVisitorDemo(db, "America/New_York"));
    const now = new Date();
    db.update(students)
      .set({ createdAt: new Date(now.getTime() - VISITOR_DEMO_MAX_AGE_MS - HOUR) })
      .run();
    expect(deleteStaleVisitorDemos(db, now)).toBe(60);
    for (const id of ids) expect(findDemoStudentRow(db, id)).toBeUndefined();
  }, 60_000);

  it("never removes real students or the admin's own demo, however old", () => {
    const real = realStudent("Real");
    const adminDemo = writeSeed(db, buildSeedData());
    const longAgo = new Date(Date.now() - 100 * 24 * HOUR);
    db.update(students).set({ createdAt: longAgo }).run();

    expect(deleteStaleVisitorDemos(db)).toBe(0);
    expect(db.select().from(students).where(eq(students.id, real)).get()).toBeDefined();
    expect(findDemoStudentRow(db, adminDemo)).toBeDefined();
  });

  it("does nothing when there are no demos", () => {
    expect(deleteStaleVisitorDemos(db)).toBe(0);
  });
});

describe("demo of a brand-new account", () => {
  it("has no courses, has not finished setup, and is a visitor demo; the sample student is set up", () => {
    const empty = findDemoStudentRow(db, createEmptyVisitorDemo(db, "America/New_York"))!;
    expect(isVisitorDemo(empty)).toBe(true);
    expect(empty.onboardingDoneAt).toBeNull();
    expect(db.select().from(courses).where(eq(courses.studentId, empty.id)).all()).toHaveLength(0);
    const sample = findDemoStudentRow(db, createVisitorDemo(db, "America/New_York"))!;
    expect(sample.onboardingDoneAt).not.toBeNull();
  });
});
