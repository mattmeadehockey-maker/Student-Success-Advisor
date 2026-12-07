"use server";

/**
 * Calendar events the student adds themselves (an exam date, a day off, a club deadline). They are saved as the
 * course's key dates, so the Calendar, the week and month views and the exam prep dates all pick them up.
 */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/shared/db/client";
import { courses, KEY_DATE_TYPES, keyDates, personalEvents } from "@/shared/db/schema";
import { getCurrentStudent } from "@/shared/data/courses";
import { isValidYmd } from "@/shared/lib/dates";
import { replan } from "@/features/planner/plan/replan";
import { EVENT_TITLE_MAX } from "./events-limits";

export interface EventResult {
  ok: boolean;
  message: string;
}

const eventSchema = z.object({
  /** A course id, or "" for an event that belongs to no course. */
  courseId: z.string(),
  title: z.string().trim().min(1, "Give the event a name.").max(EVENT_TITLE_MAX),
  date: z.string().refine(isValidYmd, "Pick a date."),
  type: z.enum(KEY_DATE_TYPES),
});

function done() {
  revalidatePath("/", "layout");
  refresh();
}

export async function addCalendarEvent(input: z.input<typeof eventSchema>): Promise<EventResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the event details." };
  const { courseId, title, date, type } = parsed.data;

  if (courseId === "") {
    db.insert(personalEvents).values({ studentId: student.id, title, date, type }).run();
    replan(db, student.id);
    done();
    return { ok: true, message: "Event added" };
  }

  const owns = db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
    .get();
  if (!owns) return { ok: false, message: "Course not found." };

  db.insert(keyDates).values({ courseId, title, date, type }).run();
  replan(db, student.id);
  done();
  return { ok: true, message: "Event added" };
}

export async function removeCalendarEvent(id: string): Promise<EventResult> {
  const student = await getCurrentStudent();
  if (!student) return { ok: false, message: "You're not signed in." };
  const personal = db
    .select({ id: personalEvents.id })
    .from(personalEvents)
    .where(and(eq(personalEvents.id, id), eq(personalEvents.studentId, student.id)))
    .get();
  if (personal) {
    db.delete(personalEvents).where(eq(personalEvents.id, id)).run();
    replan(db, student.id);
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
  replan(db, student.id);
  done();
  return { ok: true, message: "Event removed" };
}
