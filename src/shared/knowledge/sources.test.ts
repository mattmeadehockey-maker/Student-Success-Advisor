import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { assignments, chatMessages, courses, gradingCategories, journalEntries, tasks } from "@/shared/db/schema";
import { refreshStudentIndex, indexSyllabusText } from "./sources";
import { search } from "./store";

vi.mock("server-only", () => ({}));

const OPTS = { timeZone: "America/New_York", journal: true, recentChat: 2 };

function setup() {
  const db = openDb(":memory:");
  const mk = (n: string) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r.studentId;
  };
  const a = mk("ann");
  const b = mk("bob");
  const course = db
    .insert(courses)
    .values({
      studentId: a,
      name: "Organic Chemistry",
      code: "CHEM 201",
      term: "Fall 2026",
      termStartDate: "2026-09-01",
    })
    .returning()
    .get();
  const cat = db
    .insert(gradingCategories)
    .values({ courseId: course.id, name: "Midterms", weight: 40, dropLowest: 1 })
    .returning()
    .get();
  db.insert(assignments)
    .values({
      courseId: course.id,
      categoryId: cat.id,
      title: "Spectroscopy Midterm",
      pointsPossible: 100,
      score: 72,
      status: "graded",
      dueAt: new Date("2026-10-15T14:00:00Z"),
    })
    .run();
  return { db, a, b, course };
}

describe("refreshStudentIndex", () => {
  it("makes courses, tasks and journal searchable, and is a no-op the second time", () => {
    const { db, a, course } = setup();
    db.insert(tasks).values({ courseId: course.id, title: "Review NMR spectra", scheduledFor: "2026-12-09" }).run();
    db.insert(journalEntries)
      .values({ studentId: a, note: "Mono kept me in bed for a week", tag: "Sick", eventStart: "2026-10-10" })
      .run();
    expect(refreshStudentIndex(db, a, OPTS)).toBe(3);
    expect(refreshStudentIndex(db, a, OPTS)).toBe(0);
    expect(search(db, a, "spectroscopy midterm score")[0].kind).toBe("course");
    expect(search(db, a, "midterms drop lowest")[0].text).toContain("lowest 1 dropped");
    expect(search(db, a, "NMR")[0].kind).toBe("task");
    expect(search(db, a, "sick in bed")[0].kind).toBe("journal");
  });

  it("removes the journal when the student switches it off, and removed sources when they are deleted", () => {
    const { db, a, course } = setup();
    db.insert(journalEntries).values({ studentId: a, note: "Therapy appointment moved", tag: "Personal" }).run();
    refreshStudentIndex(db, a, OPTS);
    expect(search(db, a, "therapy")).toHaveLength(1);
    refreshStudentIndex(db, a, { ...OPTS, journal: false });
    expect(search(db, a, "therapy")).toEqual([]);
    db.delete(courses).where(eq(courses.id, course.id)).run();
    refreshStudentIndex(db, a, OPTS);
    expect(search(db, a, "spectroscopy")).toEqual([]);
  });

  it("indexes only chat older than the recent window, and never leaks to another student", () => {
    const { db, a, b } = setup();
    const at = (i: number) => new Date(2026, 10, 1, 10, i);
    db.insert(chatMessages)
      .values([
        { studentId: a, role: "user", content: "How do I study for orgo?", createdAt: at(1) },
        { studentId: a, role: "assistant", content: "Do practice mechanisms daily.", createdAt: at(2) },
        { studentId: a, role: "user", content: "newest question", createdAt: at(3) },
        { studentId: a, role: "assistant", content: "newest answer", createdAt: at(4) },
      ])
      .run();
    refreshStudentIndex(db, a, OPTS);
    expect(search(db, a, "practice mechanisms")[0].kind).toBe("chat");
    expect(search(db, a, "newest")).toEqual([]);
    refreshStudentIndex(db, b, OPTS);
    expect(search(db, b, "practice mechanisms")).toEqual([]);
  });
});

describe("indexSyllabusText", () => {
  it("makes syllabus passages searchable with a link to the document", () => {
    const { db, a, course } = setup();
    const doc = { id: "d1", courseId: course.id, courseLabel: "CHEM 201" };
    expect(indexSyllabusText(db, a, doc, "Late work: lose 10% per day, up to 3 days.")).toBe(true);
    expect(indexSyllabusText(db, a, doc, "Late work: lose 10% per day, up to 3 days.")).toBe(false);
    const hit = search(db, a, "late policy")[0];
    expect(hit.kind).toBe("syllabus");
    expect(hit.href).toBe("/syllabus/d1/pdf");
  });
});
