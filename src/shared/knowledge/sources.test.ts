import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { assignments, courses, gradingCategories, journalEntries, tasks } from "@/shared/db/schema";
import { addChatMessage, createConversation } from "@/features/chat/data/messages";
import { saveHabitEntry } from "@/features/journal/lib/journal";
import { refreshStudentIndex, indexSyllabusText } from "./sources";
import { search } from "./store";

vi.mock("server-only", () => ({}));

const OPTS = { timeZone: "America/New_York", journal: true };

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

  it("indexes earlier chats with their titles, leaves out the open chat, and never leaks to another student", () => {
    const { db, a, b } = setup();
    const at = (i: number) => new Date(2026, 10, 1, 10, i);
    const older = createConversation(db, a, { question: "How do I study for orgo?", at: at(1) });
    addChatMessage(db, a, older, "user", "How do I study for orgo?", at(1));
    addChatMessage(db, a, older, "assistant", "Do practice mechanisms daily.", at(2));
    const open = createConversation(db, a, { question: "newest question", at: at(3) });
    addChatMessage(db, a, open, "user", "newest question", at(3));
    addChatMessage(db, a, open, "assistant", "newest answer", at(4));
    refreshStudentIndex(db, a, { ...OPTS, openChat: open });
    const hit = search(db, a, "practice mechanisms")[0];
    expect(hit.kind).toBe("chat");
    expect(hit.title).toBe("Earlier chat, 2026-11-01 (How do I study for orgo?)");
    expect(search(db, a, "newest")).toEqual([]);
    // Once another chat is open, the old "open" one is searchable too.
    refreshStudentIndex(db, a, OPTS);
    expect(search(db, a, "newest")[0].kind).toBe("chat");
    refreshStudentIndex(db, b, OPTS);
    expect(search(db, b, "practice mechanisms")).toEqual([]);
  });

  it("indexes a saved habit only when the journal switch is on", () => {
    const { db, a } = setup();
    saveHabitEntry(db, a, { id: "test-yourself", title: "Close the book and recall", why: "Recall beats rereading." });
    refreshStudentIndex(db, a, OPTS);
    const hit = search(db, a, "recall rereading")[0];
    expect(hit.title).toBe("A habit you saved");
    refreshStudentIndex(db, a, { ...OPTS, journal: false });
    expect(search(db, a, "recall rereading")).toEqual([]);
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
