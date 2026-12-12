/**
 * The quick setup for a new account: who it is for, what it saves and what it found. No cookies or Next imports, so
 * tests run it on an in-memory database. Every function is scoped to one student.
 */

import { and, count, eq, isNotNull, sql } from "drizzle-orm";
import { nextCourseColor } from "@/features/courses/syllabus/apply";
import type { Db } from "@/shared/db/connection";
import { accountProfiles, assignments, courses, students } from "@/shared/db/schema";
import { ensureSemester, semesterLabel } from "@/shared/semesters/semesters";
import { coursesWithScores } from "./needs-scores";
import { canonicalTimeZone } from "@/shared/lib/timezone";

/**
 * The wizard is for a new account that hasn't finished or skipped it. Courses arriving while it is open (a sync, or one
 * typed in) must not close it, so the courses are not part of the test: accounts that existed before it was added are
 * all marked done by the migration.
 */
export function needsWizard(student: { onboardingDoneAt: Date | null }, demo: boolean): boolean {
  return !demo && !student.onboardingDoneAt;
}

const clean = (v: unknown, max: number): string => {
  if (typeof v !== "string") return "";
  return v.replace(/\s+/g, " ").trim().slice(0, max);
};

export interface Welcome {
  firstName: string;
  lastName: string;
  school: string | null;
  timezone: string | null;
}

export type WelcomeCheck = { ok: true; value: Welcome } | { ok: false; message: string };

export function parseWelcome(fd: FormData): WelcomeCheck {
  const firstName = clean(fd.get("firstName"), 40);
  const lastName = clean(fd.get("lastName"), 60);
  if (!firstName) return { ok: false, message: "Add your first name." };
  const school = clean(fd.get("school"), 80) || null;
  return { ok: true, value: { firstName, lastName, school, timezone: canonicalTimeZone(fd.get("timezone")) } };
}

/** Saves the welcome answers. The time zone is only taken when the browser gave a valid one. */
export function saveWelcome(db: Db, studentId: string, w: Welcome): void {
  db.update(students)
    .set({
      firstName: w.firstName,
      lastName: w.lastName || null,
      name: [w.firstName, w.lastName].filter(Boolean).join(" "),
      ...(w.timezone ? { timezone: w.timezone, timezoneSet: true } : {}),
    })
    .where(eq(students.id, studentId))
    .run();
  // Only the school: the rest of the optional profile stays open for later.
  db.insert(accountProfiles)
    .values({ studentId, school: w.school })
    .onConflictDoUpdate({ target: accountProfiles.studentId, set: { school: w.school } })
    .run();
}

export function markOnboarded(db: Db, studentId: string, at = new Date()): void {
  db.update(students)
    .set({ onboardingDoneAt: at })
    .where(and(eq(students.id, studentId), sql`${students.onboardingDoneAt} is null`))
    .run();
}

export type NewCourseCheck =
  { ok: true; value: { name: string; code: string; credits: number | null } } | { ok: false; message: string };

export function parseNewCourse(fd: FormData): NewCourseCheck {
  const name = clean(fd.get("name"), 80);
  if (!name) return { ok: false, message: "Give the course a name." };
  const code = clean(fd.get("code"), 20) || name.slice(0, 20);
  const raw = clean(fd.get("credits"), 4);
  if (!raw) return { ok: true, value: { name, code, credits: null } };
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 12) return { ok: false, message: "Credits are a whole number, like 3." };
  return { ok: true, value: { name, code, credits: n } };
}

/** The start of the term a course added today belongs to, and its name: Spring from January, Summer from June, Fall from August. */
export function currentTerm(today: Date): { term: string; startDate: string } {
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const start = m >= 8 ? `${y}-08-25` : m >= 6 ? `${y}-06-01` : `${y}-01-15`;
  return { term: semesterLabel("", start), startDate: start };
}

/** Adds a course by hand under the current semester. No grades yet; they come as the student types them in. */
export function addManualCourse(
  db: Db,
  studentId: string,
  c: { name: string; code: string; credits: number | null },
  now = new Date(),
): string {
  const { term, startDate } = currentTerm(now);
  const used = db.select({ color: courses.color }).from(courses).where(eq(courses.studentId, studentId)).all();
  return db
    .insert(courses)
    .values({
      studentId,
      semesterId: ensureSemester(db, studentId, term),
      code: c.code,
      name: c.name,
      term,
      termStartDate: startDate,
      gradedCredits: c.credits,
      color: nextCourseColor(used.map((u) => u.color)),
    })
    .returning({ id: courses.id })
    .get().id;
}

export interface OnboardingSummary {
  courses: { id: string; code: string; name: string; scored: boolean }[];
  dueDates: number;
}

/** What the student has now: their courses and how many due dates they have. */
export function onboardingSummary(db: Db, studentId: string): OnboardingSummary {
  const rows = db
    .select({ id: courses.id, code: courses.code, name: courses.name })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .orderBy(courses.createdAt)
    .all();
  const due = db
    .select({ n: count() })
    .from(assignments)
    .innerJoin(courses, eq(assignments.courseId, courses.id))
    .where(and(eq(courses.studentId, studentId), isNotNull(assignments.dueAt)))
    .get()!.n;
  const scored = coursesWithScores(db, studentId);
  return {
    courses: rows.map((r) => ({ id: r.id, code: r.code, name: r.name, scored: scored.has(r.id) })),
    dueDates: due,
  };
}
