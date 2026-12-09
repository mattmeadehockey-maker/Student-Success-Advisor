/**
 * The journal: short dated notes a student keeps about the semester. Plain functions over a database
 * handle (no server-only, no UI), so the server actions and tests share them. Every function takes the
 * student's id and touches only that student's rows.
 */

import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { JOURNAL_IMPACTS, courses, journalEntries, journalEntryCourses } from "@/shared/db/schema";
import type { Conn } from "@/shared/semesters/semesters";
import { addDays, daysBetween, isValidYmd } from "@/shared/lib/dates";
import {
  JOURNAL_COURSES_MAX,
  JOURNAL_ENTRIES_MAX,
  JOURNAL_EVENT_MAX_AHEAD_DAYS,
  JOURNAL_EVENT_MAX_DAYS,
  JOURNAL_NOTE_MAX,
  JOURNAL_TAG_MAX,
} from "./limits";

export type JournalImpact = (typeof JOURNAL_IMPACTS)[number];

/** What a student types into the entry form, once checked. */
export interface JournalInput {
  note: string;
  tag: string;
  impact: JournalImpact | null;
  courseIds: string[];
  /** The day the event starts ("YYYY-MM-DD"); null = the day the entry is written. */
  eventStart: string | null;
  /** The last day of a multi-day event; null = one day. */
  eventEnd: string | null;
}

export type InputCheck = { ok: true; value: JournalInput } | { ok: false; message: string };

/** Trims and checks the form. The course ids are checked against the student's own courses separately. */
export function checkJournalInput(raw: unknown, today?: string): InputCheck {
  const r = (raw ?? {}) as Record<string, unknown>;
  const note = typeof r.note === "string" ? r.note.trim() : "";
  if (!note) return { ok: false, message: "Write a short note." };
  if (note.length > JOURNAL_NOTE_MAX)
    return { ok: false, message: `Use ${JOURNAL_NOTE_MAX} characters or fewer for the note.` };

  const tag = typeof r.tag === "string" ? r.tag.replace(/\s+/g, " ").trim() : "";
  if (!tag) return { ok: false, message: "Pick a tag, or type your own." };
  if (tag.length > JOURNAL_TAG_MAX)
    return { ok: false, message: `Use ${JOURNAL_TAG_MAX} characters or fewer for a tag.` };

  let impact: JournalImpact | null = null;
  if (r.impact !== undefined && r.impact !== null && r.impact !== "") {
    if (!(JOURNAL_IMPACTS as readonly unknown[]).includes(r.impact))
      return { ok: false, message: "Pick how it affected you." };
    impact = r.impact as JournalImpact;
  }

  const ids = Array.isArray(r.courseIds) ? r.courseIds : [];
  if (ids.length > JOURNAL_COURSES_MAX || ids.some((i) => typeof i !== "string" || i.length === 0 || i.length > 64))
    return { ok: false, message: "Those courses can't be used." };
  const courseIds = [...new Set(ids as string[])];

  const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
  const eventStart = text(r.eventStart);
  const eventEnd = text(r.eventEnd);
  if (eventStart !== null && !isValidYmd(eventStart)) return { ok: false, message: "That start date isn't valid." };
  if (eventEnd !== null && !isValidYmd(eventEnd)) return { ok: false, message: "That end date isn't valid." };
  if (eventEnd !== null && eventStart === null) return { ok: false, message: "Add a start date before an end date." };
  if (eventStart !== null && eventEnd !== null) {
    if (eventEnd < eventStart) return { ok: false, message: "The end date can't be before the start date." };
    if (daysBetween(eventStart, eventEnd) > JOURNAL_EVENT_MAX_DAYS)
      return { ok: false, message: `An event can last at most ${JOURNAL_EVENT_MAX_DAYS} days.` };
  }
  if (eventStart !== null && today && eventStart > addDays(today, JOURNAL_EVENT_MAX_AHEAD_DAYS))
    return { ok: false, message: "That start date is too far ahead." };

  return { ok: true, value: { note, tag, impact, courseIds, eventStart, eventEnd: eventStart ? eventEnd : null } };
}

export type WriteResult = { ok: true; id: string } | { ok: false; message: string };

/** True when every id is one of this student's courses (an empty list is fine). */
function ownCourses(db: Conn, studentId: string, courseIds: string[]): boolean {
  if (courseIds.length === 0) return true;
  const found = db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.studentId, studentId), inArray(courses.id, courseIds)))
    .all();
  return found.length === courseIds.length;
}

function setCourses(db: Conn, entryId: string, courseIds: string[]) {
  db.delete(journalEntryCourses).where(eq(journalEntryCourses.entryId, entryId)).run();
  if (courseIds.length > 0) {
    db.insert(journalEntryCourses)
      .values(courseIds.map((courseId) => ({ entryId, courseId })))
      .run();
  }
}

export function addJournalEntry(db: Conn, studentId: string, input: JournalInput, now: Date = new Date()): WriteResult {
  const total =
    db.select({ n: count() }).from(journalEntries).where(eq(journalEntries.studentId, studentId)).get()?.n ?? 0;
  if (total >= JOURNAL_ENTRIES_MAX)
    return { ok: false, message: `The journal is full (${JOURNAL_ENTRIES_MAX} entries). Delete some old ones first.` };
  if (!ownCourses(db, studentId, input.courseIds)) return { ok: false, message: "One of those courses wasn't found." };
  const row = db
    .insert(journalEntries)
    .values({
      studentId,
      createdAt: now,
      note: input.note,
      tag: input.tag,
      impact: input.impact,
      eventStart: input.eventStart,
      eventEnd: input.eventEnd,
    })
    .returning({ id: journalEntries.id })
    .get();
  setCourses(db, row.id, input.courseIds);
  return { ok: true, id: row.id };
}

/** Edits the note, tag, impact, courses and event dates. The date and time it was written stay as they were. */
export function updateJournalEntry(db: Conn, studentId: string, entryId: string, input: JournalInput): WriteResult {
  const own = db
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(
      and(eq(journalEntries.id, entryId), eq(journalEntries.studentId, studentId), eq(journalEntries.kind, "note")),
    )
    .get();
  if (!own) return { ok: false, message: "Entry not found." };
  if (!ownCourses(db, studentId, input.courseIds)) return { ok: false, message: "One of those courses wasn't found." };
  db.update(journalEntries)
    .set({
      note: input.note,
      tag: input.tag,
      impact: input.impact,
      eventStart: input.eventStart,
      eventEnd: input.eventEnd,
    })
    .where(eq(journalEntries.id, own.id))
    .run();
  setCourses(db, own.id, input.courseIds);
  return { ok: true, id: own.id };
}

export function deleteJournalEntry(db: Conn, studentId: string, entryId: string): boolean {
  const gone = db
    .delete(journalEntries)
    .where(
      and(eq(journalEntries.id, entryId), eq(journalEntries.studentId, studentId), eq(journalEntries.kind, "note")),
    )
    .returning({ id: journalEntries.id })
    .all();
  return gone.length > 0;
}

export interface StoredEntry {
  id: string;
  createdAt: Date;
  note: string;
  tag: string;
  impact: JournalImpact | null;
  courseIds: string[];
  /** Null on entries from before event dates existed: they count as the day they were written. */
  eventStart: string | null;
  eventEnd: string | null;
}

/** Every entry the student has written, oldest first. Saved habits are left out (see listSavedHabits). */
export function listJournal(db: Conn, studentId: string): StoredEntry[] {
  const rows = db
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.studentId, studentId), eq(journalEntries.kind, "note")))
    .orderBy(asc(journalEntries.createdAt), asc(journalEntries.id))
    .all();
  if (rows.length === 0) return [];
  const links = db
    .select()
    .from(journalEntryCourses)
    .where(
      inArray(
        journalEntryCourses.entryId,
        rows.map((r) => r.id),
      ),
    )
    .all();
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    note: r.note,
    tag: r.tag,
    impact: r.impact,
    eventStart: r.eventStart,
    eventEnd: r.eventEnd,
    courseIds: links.filter((l) => l.entryId === r.id).map((l) => l.courseId),
  }));
}

// ---------------------------------------------------------------------------
// Saved habits: journal rows of kind "habit", kept apart from entries. The note holds the title, a new line, then why.

export interface SavedHabit {
  /** The journal row's id (what Remove deletes). */
  id: string;
  habitId: string;
  title: string;
  why: string;
  savedAt: Date;
}

export const HABIT_TAG = "Habit";

/** Saves a habit from the Advisor's habit card. Saving the same habit twice keeps the first. */
export function saveHabitEntry(
  db: Conn,
  studentId: string,
  habit: { id: string; title: string; why: string },
  now: Date = new Date(),
): WriteResult {
  const have = db
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(
      and(
        eq(journalEntries.studentId, studentId),
        eq(journalEntries.kind, "habit"),
        eq(journalEntries.habitId, habit.id),
      ),
    )
    .get();
  if (have) return { ok: true, id: have.id };
  const total =
    db.select({ n: count() }).from(journalEntries).where(eq(journalEntries.studentId, studentId)).get()?.n ?? 0;
  if (total >= JOURNAL_ENTRIES_MAX)
    return { ok: false, message: `The journal is full (${JOURNAL_ENTRIES_MAX} entries). Delete some old ones first.` };
  const row = db
    .insert(journalEntries)
    .values({
      studentId,
      createdAt: now,
      kind: "habit",
      habitId: habit.id,
      note: `${habit.title}\n${habit.why}`.slice(0, JOURNAL_NOTE_MAX),
      tag: HABIT_TAG,
      impact: null,
    })
    .returning({ id: journalEntries.id })
    .get();
  return { ok: true, id: row.id };
}

/** The student's saved habits, newest first. */
export function listSavedHabits(db: Conn, studentId: string): SavedHabit[] {
  return db
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.studentId, studentId), eq(journalEntries.kind, "habit")))
    .orderBy(desc(journalEntries.createdAt), desc(journalEntries.id))
    .all()
    .map((r) => {
      const [title, ...rest] = r.note.split("\n");
      return { id: r.id, habitId: r.habitId ?? "", title, why: rest.join(" "), savedAt: r.createdAt };
    });
}

/** Removes a saved habit (never a journal entry). */
export function removeSavedHabit(db: Conn, studentId: string, entryId: string): boolean {
  const gone = db
    .delete(journalEntries)
    .where(
      and(eq(journalEntries.id, entryId), eq(journalEntries.studentId, studentId), eq(journalEntries.kind, "habit")),
    )
    .returning({ id: journalEntries.id })
    .all();
  return gone.length > 0;
}
