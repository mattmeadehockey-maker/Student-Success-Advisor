/**
 * What the floating journal button needs on every page: the student's courses, the current semester and every entry.
 * A light read (no grade maths), scoped to the signed-in student.
 */

import "server-only";
import { asc, eq } from "drizzle-orm";
import { withCourseLabel } from "@/lib/course-name";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { courses } from "@/lib/db/schema";
import { listJournal } from "@/lib/journal/journal";
import { listSemesters } from "@/lib/semesters/semesters";
import { numberEntries, type JournalEntryView } from "@/lib/stats/journal-view";

export interface JournalPanelData {
  courses: { id: string; code: string; color: string; semesterId: string | null }[];
  /** The newest semester that has courses: the one the Dashboard calls current. */
  currentSemesterId: string | null;
  entries: JournalEntryView[];
  timeZone: string;
}

export async function getJournalPanel(): Promise<JournalPanelData> {
  const student = await getCurrentStudent();
  const rows = db
    .select({
      id: courses.id,
      code: courses.code,
      displayName: courses.displayName,
      color: courses.color,
      semesterId: courses.semesterId,
    })
    .from(courses)
    .where(eq(courses.studentId, student.id))
    .orderBy(asc(courses.code))
    .all();
  const withCourses = new Set(rows.map((r) => r.semesterId));
  const current = listSemesters(db, student.id).find((s) => withCourses.has(s.id));
  return {
    courses: rows.map((r) => {
      const c = withCourseLabel(r);
      return { id: c.id, code: c.code, color: c.color, semesterId: c.semesterId };
    }),
    currentSemesterId: current?.id ?? null,
    entries: numberEntries(listJournal(db, student.id), student.timezone),
    timeZone: student.timezone,
  };
}
