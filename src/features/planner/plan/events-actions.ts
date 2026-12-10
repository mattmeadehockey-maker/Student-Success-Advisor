"use server";

/**
 * Calendar events the student adds themselves (an exam date, a club meeting, an appointment). Each can be tied to
 * a course (it takes the course's colour) or wear a label, and can have times, a location, notes and a repeat.
 */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/shared/db/client";
import { courses, EVENT_LABELS, EVENT_REPEATS, KEY_DATE_TYPES, keyDates, personalEvents } from "@/shared/db/schema";
import { getCurrentStudent } from "@/shared/data/courses";
import { isValidTime, isValidYmd } from "@/shared/lib/dates";
import { EVENT_LOCATION_MAX, EVENT_NOTES_MAX, EVENT_TITLE_MAX } from "./events-limits";

export interface EventResult {
  ok: boolean;
  message: string;
}

const eventSchema = z.object({
  /** A course id, or "" for an event that wears a label instead. */
  courseId: z.string(),
  label: z.enum(EVENT_LABELS).default("personal"),
  title: z.string().trim().min(1, "Give the event a name.").max(EVENT_TITLE_MAX),
  date: z.string().refine(isValidYmd, "Pick a date."),
  /** "" for a one-day event. */
  endDate: z.string().default(""),
  /** "" when the event is all day. */
  startTime: z.string().default(""),
  endTime: z.string().default(""),
  type: z.enum(KEY_DATE_TYPES),
  location: z.string().trim().max(EVENT_LOCATION_MAX).default(""),
  notes: z.string().trim().max(EVENT_NOTES_MAX).default(""),
  repeat: z.enum(EVENT_REPEATS).default("none"),
  repeatUntil: z.string().default(""),
});

export type EventInput = z.input<typeof eventSchema>;

function done() {
  revalidatePath("/", "layout");
  refresh();
}

/** Checks the whole event and turns it into the columns to save, or says what is wrong. */
function toRow(input: EventInput): { ok: true; row: ReturnType<typeof rowOf> } | { ok: false; message: string } {
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the event details." };
  const e = parsed.data;
  if (e.endDate && !isValidYmd(e.endDate)) return { ok: false, message: "Pick a valid end date." };
  if (e.endDate && e.endDate < e.date) return { ok: false, message: "The event can't end before it starts." };
  if (e.startTime && !isValidTime(e.startTime)) return { ok: false, message: "Pick a valid start time." };
  if (e.endTime && !isValidTime(e.endTime)) return { ok: false, message: "Pick a valid end time." };
  if (e.endTime && !e.startTime) return { ok: false, message: "Add a start time too." };
  const lastDay = e.endDate || e.date;
  if (e.startTime && e.endTime && lastDay === e.date && e.endTime < e.startTime)
    return { ok: false, message: "The event can't end before it starts." };
  if (e.repeat !== "none" && e.repeatUntil) {
    if (!isValidYmd(e.repeatUntil)) return { ok: false, message: "Pick a valid date to repeat until." };
    if (e.repeatUntil < e.date) return { ok: false, message: "Repeat until a day on or after the event." };
  }
  return { ok: true, row: rowOf(e) };
}

function rowOf(e: z.output<typeof eventSchema>) {
  return {
    title: e.title,
    date: e.date,
    type: e.type,
    courseId: e.courseId || null,
    label: e.courseId ? null : e.label,
    endDate: e.endDate && e.endDate > e.date ? e.endDate : null,
    startTime: e.startTime || null,
    endTime: e.startTime && e.endTime ? e.endTime : null,
    location: e.location || null,
    notes: e.notes || null,
    repeat: e.repeat,
    repeatUntil: e.repeat !== "none" && e.repeatUntil ? e.repeatUntil : null,
  };
}

function ownsCourse(studentId: string, courseId: string): boolean {
  if (!courseId) return true;
  return !!db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
}

export async function addCalendarEvent(input: EventInput): Promise<EventResult> {
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) return { ok: false, message: "You're not signed in." };
  const checked = toRow(input);
  if (!checked.ok) return checked;
  if (!ownsCourse(student.id, checked.row.courseId ?? "")) return { ok: false, message: "Course not found." };
  db.insert(personalEvents)
    .values({ studentId: student.id, ...checked.row })
    .run();
  done();
  return { ok: true, message: "Event added" };
}

export async function updateCalendarEvent(id: string, input: EventInput): Promise<EventResult> {
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) return { ok: false, message: "You're not signed in." };
  const checked = toRow(input);
  if (!checked.ok) return checked;
  if (!ownsCourse(student.id, checked.row.courseId ?? "")) return { ok: false, message: "Course not found." };
  const res = db
    .update(personalEvents)
    .set(checked.row)
    .where(and(eq(personalEvents.id, id), eq(personalEvents.studentId, student.id)))
    .run();
  if (res.changes === 0) return { ok: false, message: "Event not found." };
  done();
  return { ok: true, message: "Event saved" };
}

export async function removeCalendarEvent(id: string): Promise<EventResult> {
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) return { ok: false, message: "You're not signed in." };
  const personal = db
    .select({ id: personalEvents.id })
    .from(personalEvents)
    .where(and(eq(personalEvents.id, id), eq(personalEvents.studentId, student.id)))
    .get();
  if (personal) {
    db.delete(personalEvents).where(eq(personalEvents.id, id)).run();
    done();
    return { ok: true, message: "Event removed" };
  }
  const row = db
    .select({ id: keyDates.id, courseId: keyDates.courseId })
    .from(keyDates)
    .innerJoin(courses, eq(courses.id, keyDates.courseId))
    .where(and(eq(keyDates.id, id), eq(courses.studentId, student.id)))
    .get();
  if (!row) return { ok: false, message: "Event not found." };
  db.delete(keyDates).where(eq(keyDates.id, id)).run();
  done();
  return { ok: true, message: "Event removed" };
}
