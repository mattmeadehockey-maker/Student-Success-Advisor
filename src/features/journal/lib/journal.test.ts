import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { courses, semesters, students } from "@/shared/db/schema";
import {
  addJournalEntry,
  checkJournalInput,
  deleteJournalEntry,
  listJournal,
  updateJournalEntry,
  type JournalInput,
} from "./journal";
import { JOURNAL_ENTRIES_MAX, JOURNAL_NOTE_MAX, JOURNAL_TAG_MAX } from "./limits";

describe("checkJournalInput", () => {
  const ok = { note: "  Three exams this week  ", tag: "Busy   week", impact: "negative", courseIds: ["a", "a", "b"] };

  it("trims, tidies the tag and drops repeated courses", () => {
    expect(checkJournalInput(ok)).toEqual({
      ok: true,
      value: {
        note: "Three exams this week",
        tag: "Busy week",
        impact: "negative",
        courseIds: ["a", "b"],
        eventStart: null,
        eventEnd: null,
      },
    });
  });

  it("treats impact and courses as optional", () => {
    expect(checkJournalInput({ note: "x", tag: "Sick" })).toEqual({
      ok: true,
      value: { note: "x", tag: "Sick", impact: null, courseIds: [], eventStart: null, eventEnd: null },
    });
    expect(checkJournalInput({ note: "x", tag: "Sick", impact: "" })).toMatchObject({ ok: true });
  });

  it("needs a note and a tag", () => {
    expect(checkJournalInput({ ...ok, note: "   " })).toMatchObject({ ok: false });
    expect(checkJournalInput({ ...ok, tag: " " })).toMatchObject({ ok: false });
    expect(checkJournalInput(null)).toMatchObject({ ok: false });
    expect(checkJournalInput("note")).toMatchObject({ ok: false });
  });

  it("stops too-long notes and tags, and unknown impacts", () => {
    expect(checkJournalInput({ ...ok, note: "x".repeat(JOURNAL_NOTE_MAX) })).toMatchObject({ ok: true });
    expect(checkJournalInput({ ...ok, note: "x".repeat(JOURNAL_NOTE_MAX + 1) })).toMatchObject({ ok: false });
    expect(checkJournalInput({ ...ok, tag: "t".repeat(JOURNAL_TAG_MAX + 1) })).toMatchObject({ ok: false });
    expect(checkJournalInput({ ...ok, impact: "huge" })).toMatchObject({ ok: false });
  });

  it("refuses course lists that aren't lists of ids", () => {
    expect(checkJournalInput({ ...ok, courseIds: [1] })).toMatchObject({ ok: false });
    expect(checkJournalInput({ ...ok, courseIds: [""] })).toMatchObject({ ok: false });
    expect(checkJournalInput({ ...ok, courseIds: Array.from({ length: 31 }, (_, i) => `c${i}`) })).toMatchObject({
      ok: false,
    });
  });
});

describe("journal entries", () => {
  let db: Db;
  let a: { studentId: string; courseId: string };
  let b: { studentId: string; courseId: string };

  const student = (name: string) => {
    const studentId = db.insert(students).values({ name }).returning().get().id;
    const semesterId = db.insert(semesters).values({ studentId, name: "Fall" }).returning().get().id;
    const courseId = db
      .insert(courses)
      .values({ studentId, semesterId, code: "X 1", name: "X", term: "Fall", termStartDate: "2026-08-31" })
      .returning()
      .get().id;
    return { studentId, courseId };
  };
  const input = (extra: Partial<JournalInput> = {}): JournalInput => ({
    note: "Busy week",
    tag: "Busy week",
    impact: null,
    courseIds: [],
    eventStart: null,
    eventEnd: null,
    ...extra,
  });
  const T = (n: number) => new Date(Date.UTC(2026, 8, n, 15));

  beforeEach(() => {
    db = openDb(":memory:");
    a = student("A");
    b = student("B");
  });

  it("adds an entry with its time and courses, and lists it back oldest first", () => {
    const second = addJournalEntry(db, a.studentId, input({ note: "second", courseIds: [a.courseId] }), T(9));
    const first = addJournalEntry(db, a.studentId, input({ note: "first", impact: "positive" }), T(2));
    expect(first.ok && second.ok).toBe(true);
    const list = listJournal(db, a.studentId);
    expect(list.map((e) => e.note)).toEqual(["first", "second"]);
    expect(list[0]).toMatchObject({ impact: "positive", courseIds: [] });
    expect(list[1].courseIds).toEqual([a.courseId]);
    expect(list[1].createdAt.getTime()).toBe(T(9).getTime());
  });

  it("keeps each student's journal separate", () => {
    addJournalEntry(db, a.studentId, input({ note: "A's" }), T(1));
    addJournalEntry(db, b.studentId, input({ note: "B's" }), T(1));
    expect(listJournal(db, a.studentId).map((e) => e.note)).toEqual(["A's"]);
    expect(listJournal(db, b.studentId).map((e) => e.note)).toEqual(["B's"]);
  });

  it("refuses to attach another student's course, and saves nothing", () => {
    const r = addJournalEntry(db, a.studentId, input({ courseIds: [a.courseId, b.courseId] }), T(1));
    expect(r).toMatchObject({ ok: false });
    expect(listJournal(db, a.studentId)).toEqual([]);
    expect(addJournalEntry(db, a.studentId, input({ courseIds: ["nope"] }), T(1))).toMatchObject({ ok: false });
  });

  it("edits the note, tag, impact and courses but keeps the time written", () => {
    const made = addJournalEntry(db, a.studentId, input({ courseIds: [a.courseId] }), T(3));
    if (!made.ok) throw new Error("not added");
    const r = updateJournalEntry(db, a.studentId, made.id, input({ note: "Changed", tag: "Sick", impact: "negative" }));
    expect(r).toMatchObject({ ok: true });
    const [entry] = listJournal(db, a.studentId);
    expect(entry).toMatchObject({ note: "Changed", tag: "Sick", impact: "negative", courseIds: [] });
    expect(entry.createdAt.getTime()).toBe(T(3).getTime());
  });

  it("won't edit or delete someone else's entry", () => {
    const theirs = addJournalEntry(db, b.studentId, input({ note: "B's" }), T(1));
    if (!theirs.ok) throw new Error("not added");
    expect(updateJournalEntry(db, a.studentId, theirs.id, input({ note: "hacked" }))).toMatchObject({ ok: false });
    expect(deleteJournalEntry(db, a.studentId, theirs.id)).toBe(false);
    expect(listJournal(db, b.studentId).map((e) => e.note)).toEqual(["B's"]);
  });

  it("won't let an edit attach another student's course", () => {
    const mine = addJournalEntry(db, a.studentId, input(), T(1));
    if (!mine.ok) throw new Error("not added");
    expect(updateJournalEntry(db, a.studentId, mine.id, input({ courseIds: [b.courseId] }))).toMatchObject({
      ok: false,
    });
    expect(listJournal(db, a.studentId)[0].courseIds).toEqual([]);
  });

  it("deletes an entry and its course links", () => {
    const made = addJournalEntry(db, a.studentId, input({ courseIds: [a.courseId] }), T(1));
    if (!made.ok) throw new Error("not added");
    expect(deleteJournalEntry(db, a.studentId, made.id)).toBe(true);
    expect(deleteJournalEntry(db, a.studentId, made.id)).toBe(false);
    expect(listJournal(db, a.studentId)).toEqual([]);
  });

  it("removes the links when a course is deleted, and the entries when a student is", () => {
    addJournalEntry(db, a.studentId, input({ courseIds: [a.courseId] }), T(1));
    db.delete(courses).run();
    expect(listJournal(db, a.studentId)[0].courseIds).toEqual([]);
    db.delete(students).run();
    expect(listJournal(db, a.studentId)).toEqual([]);
  });

  it("stops at the journal's size cap", () => {
    for (let i = 0; i < JOURNAL_ENTRIES_MAX; i++) addJournalEntry(db, a.studentId, input({ note: `n${i}` }), T(1));
    expect(addJournalEntry(db, a.studentId, input(), T(2))).toMatchObject({ ok: false });
    expect(addJournalEntry(db, b.studentId, input(), T(2))).toMatchObject({ ok: true });
  });

  it("saves and lists the event dates, and an edit can change them", () => {
    const { studentId } = a;
    const made = addJournalEntry(db, studentId, input({ eventStart: "2026-09-22", eventEnd: "2026-09-24" }));
    if (!made.ok) throw new Error("fixture");
    expect(listJournal(db, studentId)[0]).toMatchObject({ eventStart: "2026-09-22", eventEnd: "2026-09-24" });
    updateJournalEntry(db, studentId, made.id, input({ eventStart: "2026-10-01", eventEnd: null }));
    expect(listJournal(db, studentId)[0]).toMatchObject({ eventStart: "2026-10-01", eventEnd: null });
  });
});

describe("event dates", () => {
  const base = { note: "Trip", tag: "Travel" };

  it("accepts a one-day or multi-day event, or none", () => {
    expect(checkJournalInput(base, "2026-09-10")).toMatchObject({
      ok: true,
      value: { eventStart: null, eventEnd: null },
    });
    expect(checkJournalInput({ ...base, eventStart: "2026-09-22" }, "2026-09-10")).toMatchObject({
      ok: true,
      value: { eventStart: "2026-09-22", eventEnd: null },
    });
    expect(
      checkJournalInput({ ...base, eventStart: "2026-09-22", eventEnd: "2026-09-24" }, "2026-09-10"),
    ).toMatchObject({
      ok: true,
      value: { eventStart: "2026-09-22", eventEnd: "2026-09-24" },
    });
  });

  it("rejects bad dates, an end before the start, an end with no start, and far-off or very long events", () => {
    const bad = (extra: object) => checkJournalInput({ ...base, ...extra }, "2026-09-10").ok;
    expect(bad({ eventStart: "2026-02-30" })).toBe(false);
    expect(bad({ eventStart: "soon" })).toBe(false);
    expect(bad({ eventStart: "2026-09-22", eventEnd: "2026-09-20" })).toBe(false);
    expect(bad({ eventEnd: "2026-09-20" })).toBe(false);
    expect(bad({ eventStart: "2026-09-22", eventEnd: "2027-06-01" })).toBe(false);
    expect(bad({ eventStart: "2028-01-01" })).toBe(false);
  });
});
