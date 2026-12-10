import { describe, expect, it } from "vitest";
import { openDb } from "./connection";
import { summarizeCourse } from "./mappers";
import { buildSeedData, demoTermStart, ymd } from "./seed-data";
import { courses, students } from "./schema";
import { ownCourseCount, writeFresh, writeSeed } from "./seed";

// Fixed "now": Wednesday 2 Dec 2026, 12:00 local.
const NOW = new Date(2026, 11, 2, 12, 0);

describe("demo seed data", () => {
  const data = buildSeedData(NOW);

  it("puts now in week 15 of a semester that starts on a Monday", () => {
    const start = demoTermStart(NOW);
    expect(start.getDay()).toBe(1);
    expect(ymd(start)).toBe("2026-08-24");
    expect(data.term).toBe("Fall 2026");
  });

  it("has 4 courses mixing weighted and points mode, with drops and a final", () => {
    expect(data.courses).toHaveLength(4);
    expect(new Set(data.courses.map((c) => c.gradingMode))).toEqual(new Set(["weighted", "points"]));
    for (const c of data.courses) {
      expect(c.categories.some((cat) => cat.dropLowest > 0)).toBe(true);
      expect(c.assignments.some((a) => /final/i.test(a.title) && a.status === "upcoming")).toBe(true);
    }
  });

  it("marks past items graded (with a score) and future items upcoming", () => {
    for (const c of data.courses) {
      for (const a of c.assignments) {
        if (a.status === "graded") {
          expect(a.score).not.toBeNull();
          expect(a.dueAt.getTime()).toBeLessThan(NOW.getTime());
        }
        if (a.status === "upcoming") expect(a.dueAt.getTime()).toBeGreaterThan(NOW.getTime());
      }
    }
  });

  it("covers missing, excused, submitted and extra-credit cases", () => {
    const all = data.courses.flatMap((c) => c.assignments);
    expect(all.some((a) => a.status === "missing")).toBe(true);
    expect(all.some((a) => a.status === "excused")).toBe(true);
    expect(all.some((a) => a.status === "submitted")).toBe(true);
    expect(all.some((a) => a.isExtraCredit)).toBe(true);
  });

  it("is deterministic", () => {
    expect(JSON.stringify(buildSeedData(NOW))).toBe(JSON.stringify(data));
  });
});

describe("seed → database → engine", () => {
  it("writes, reads back and summarizes every course", () => {
    const db = openDb(":memory:");
    writeSeed(db, buildSeedData(NOW));

    const bundles = db.query.courses
      .findMany({
        with: { categories: true, scale: true, assignments: true, gradeRules: true },
      })
      .sync();
    expect(bundles).toHaveLength(4);

    const summaries = Object.fromEntries(bundles.map((b) => [b.code, summarizeCourse(b, NOW)]));
    for (const s of Object.values(summaries)) {
      expect(s.current.percent).not.toBeNull();
      expect(s.current.percent!).toBeGreaterThan(60);
      expect(s.current.percent!).toBeLessThanOrEqual(100);
      expect(s.nextDeadline).not.toBeNull();
      expect(s.required.remainingItemIds.length).toBeGreaterThan(0);
    }

    // The demo is meant to show a spread of standings.
    expect(summaries["CHEM 201"].standing).toBe("at-risk");
    expect(summaries["CHEM 201"].required.status).toBe("achievable"); // hard but possible
    expect(summaries["HIST 115"].standing).toBe("watch");
    expect(summaries["STAT 210"].standing).toBe("on-track");
    expect(summaries["CHEM 201"].unmodeledRuleCount).toBe(1);
    expect(summaries["CHEM 201"].nextDeadline?.title).toBe("Exam 3");
  });

  it("cascades deletes from the student", () => {
    const db = openDb(":memory:");
    writeSeed(db, buildSeedData(NOW));
    db.$client.exec("DELETE FROM students");
    expect(db.$client.prepare("SELECT COUNT(*) AS n FROM assignments").get()).toEqual({ n: 0 });
  });
});

describe("starting fresh", () => {
  it("replaces the demo with an empty student, keeping the daily cap", () => {
    const db = openDb(":memory:");
    writeSeed(db, buildSeedData(NOW));
    db.update(students).set({ dailyHoursCap: 4.5 }).run();
    expect(ownCourseCount(db)).toBe(0); // demo courses don't count as the student's own

    writeFresh(db, "America/Chicago");
    expect(db.select().from(students).all()).toMatchObject([
      { name: "Student", timezone: "America/Chicago", dailyHoursCap: 4.5 },
    ]);
    for (const table of ["courses", "assignments", "tasks", "syllabus_docs", "canvas_courses"]) {
      expect(db.$client.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
  });

  it("counts courses the student added, so they aren't wiped by accident", () => {
    const db = openDb(":memory:");
    const { studentId } = writeFresh(db, "America/New_York");
    expect(db.select().from(students).get()?.dailyHoursCap).toBe(3); // default when there was no student
    db.insert(courses)
      .values({
        studentId,
        name: "Principles of Marketing",
        code: "MKT 2000",
        term: "Fall 2026",
        termStartDate: "2026-08-24",
      })
      .run();
    expect(ownCourseCount(db)).toBe(1);
  });
});

describe("the sample student's times and credits", () => {
  it("puts due times on the wall clock of the given time zone, and gives every course credits", () => {
    for (const tz of ["America/Los_Angeles", "Europe/Berlin", "UTC"]) {
      const data = buildSeedData(NOW, tz);
      const chem = data.courses.find((c) => c.code === "CHEM 201")!;
      const final = chem.assignments.find((a) => a.title === "Final Exam")!;
      const wall = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(
        final.dueAt,
      );
      expect(wall).toBe("08:00");
      expect(data.student.timezone).toBe(tz);
    }
    expect(buildSeedData(NOW).courses.every((c) => c.credits > 0)).toBe(true);
  });
});
