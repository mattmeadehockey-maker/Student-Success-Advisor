/**
 * What an advising office may see about its school's students: a short summary and alerts per student, and an office
 * roll-up. Never chat text, journal entries, notes or file contents: this module reads grades-standing facts only, and
 * only for students covered by the advisor's own school (students.schoolId), and only while the school's advisor view
 * is on and its license has not ended. No Next imports, so tests use an in-memory database.
 */

import { and, asc, eq, inArray } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, assignments, courses, schoolAdvisors, schools, studentSegments } from "@/shared/db/schema";
import { studentsInSchool, type School } from "./schools";

/** Makes an account an advisor of a school (one school per account; moving one replaces the old). */
export function addAdvisor(db: Db, schoolId: string, accountId: string): void {
  db.insert(schoolAdvisors)
    .values({ schoolId, accountId })
    .onConflictDoUpdate({ target: schoolAdvisors.accountId, set: { schoolId } })
    .run();
}

export function removeAdvisor(db: Db, accountId: string): void {
  db.delete(schoolAdvisors).where(eq(schoolAdvisors.accountId, accountId)).run();
}

/** The accounts that advise a school (for the Admin page). */
export function listAdvisors(db: Db, schoolId: string): { accountId: string; username: string }[] {
  return db
    .select({ accountId: accounts.id, username: accounts.username })
    .from(schoolAdvisors)
    .innerJoin(accounts, eq(schoolAdvisors.accountId, accounts.id))
    .where(eq(schoolAdvisors.schoolId, schoolId))
    .orderBy(asc(accounts.username))
    .all();
}

/** Turns a school's advisor view on or off. Off until the data agreement is signed. */
export function setAdvisorView(db: Db, schoolId: string, on: boolean): void {
  db.update(schools).set({ advisorViewEnabled: on }).where(eq(schools.id, schoolId)).run();
}

/** The school this account may view as an advisor, or null (not an advisor, view off, or license ended). */
export function advisorSchoolFor(db: Db, accountId: string): School | null {
  const row = db
    .select({ school: schools })
    .from(schoolAdvisors)
    .innerJoin(schools, eq(schoolAdvisors.schoolId, schools.id))
    .where(eq(schoolAdvisors.accountId, accountId))
    .get();
  if (!row || !row.school.advisorViewEnabled || row.school.status === "ended") return null;
  return row.school;
}

export interface AdvisorCourse {
  name: string;
  letter: string | null;
  percent: number | null;
}

export interface AdvisorRow {
  studentId: string;
  name: string;
  courses: AdvisorCourse[];
  missing: number;
  alerts: string[];
  /** How recently they used the app, in plain words; null when unknown. */
  activity: string | null;
}

const MISSING_ALERT_AT = 3;
const DROP_ALERT_POINTS = 5;
const ACTIVITY: Record<string, string> = {
  new: "New",
  stalled_setup: "Has not finished setup",
  active: "Active this week",
  cooling: "Not active for 1 to 3 weeks",
  dormant: "Not active for over 3 weeks",
  lapsed: "Not active for over 2 months",
};

/** The school's students with a summary and alerts each, alerts first. Reads standing facts only. */
export function advisorStudents(db: Db, schoolId: string): AdvisorRow[] {
  const members = studentsInSchool(db, schoolId);
  if (members.length === 0) return [];
  const ids = members.map((m) => m.id);
  const segments = new Map(
    db
      .select()
      .from(studentSegments)
      .where(inArray(studentSegments.studentId, ids))
      .all()
      .map((r) => [r.studentId, r]),
  );
  const courseRows = db
    .select({ id: courses.id, studentId: courses.studentId, name: courses.name, code: courses.code })
    .from(courses)
    .where(inArray(courses.studentId, ids))
    .orderBy(asc(courses.code))
    .all();
  const courseById = new Map(courseRows.map((c) => [c.id, c]));
  const missingByStudent = new Map<string, number>();
  if (courseRows.length) {
    const missing = db
      .select({ courseId: assignments.courseId })
      .from(assignments)
      .where(
        and(
          eq(assignments.status, "missing"),
          inArray(
            assignments.courseId,
            courseRows.map((c) => c.id),
          ),
        ),
      )
      .all();
    for (const m of missing) {
      const owner = courseById.get(m.courseId)?.studentId;
      if (owner) missingByStudent.set(owner, (missingByStudent.get(owner) ?? 0) + 1);
    }
  }

  const rows = members.map((m): AdvisorRow => {
    const seg = segments.get(m.id);
    const mine = courseRows.filter((c) => c.studentId === m.id);
    const list: AdvisorCourse[] = mine.map((c) => ({
      name: c.code || c.name,
      letter: seg?.letters?.[c.id]?.letter ?? null,
      percent: seg?.letters?.[c.id]?.percent ?? null,
    }));
    const alerts: string[] = [];
    if (seg?.signals.includes("below_target")) alerts.push("A course is below the student's own goal");
    const missing = missingByStudent.get(m.id) ?? 0;
    if (missing >= MISSING_ALERT_AT) alerts.push(`${missing} missing assignments`);
    for (const c of mine) {
      const now = seg?.letters?.[c.id]?.percent;
      const before = seg?.prevLetters?.[c.id]?.percent;
      if (now != null && before != null && before - now >= DROP_ALERT_POINTS)
        alerts.push(`${c.code || c.name} fell ${Math.round(before - now)} points`);
    }
    if (seg && (seg.stage === "dormant" || seg.stage === "lapsed")) alerts.push("Has stopped using the app");
    return {
      studentId: m.id,
      name: m.name,
      courses: list,
      missing,
      alerts,
      activity: seg ? (ACTIVITY[seg.stage] ?? null) : null,
    };
  });
  return rows.sort((a, b) => b.alerts.length - a.alerts.length || a.name.localeCompare(b.name));
}

export interface OfficeView {
  students: number;
  withAlerts: number;
  /** Alert wording and how many students have it, most common first. */
  commonAlerts: { alert: string; students: number }[];
  /** Courses where several students are below their goal or fell, most first (never fewer than MIN_GROUP). */
  hardCourses: { course: string; students: number }[];
}

/** A group smaller than this is not shown, so a number never points at one student. */
export const MIN_GROUP = 3;

export function officeView(rows: AdvisorRow[]): OfficeView {
  const alertCount = new Map<string, number>();
  const courseCount = new Map<string, number>();
  for (const r of rows) {
    for (const a of r.alerts) {
      const kind = /^\d+ missing assignments$/.test(a)
        ? "Several missing assignments"
        : a.replace(/ fell \d+ points$/, " fell");
      alertCount.set(kind, (alertCount.get(kind) ?? 0) + 1);
      const fell = /^(.*) fell \d+ points$/.exec(a);
      if (fell) courseCount.set(fell[1], (courseCount.get(fell[1]) ?? 0) + 1);
    }
  }
  const top = (m: Map<string, number>) =>
    [...m.entries()].filter(([, n]) => n >= MIN_GROUP).sort((a, b) => b[1] - a[1]);
  return {
    students: rows.length,
    withAlerts: rows.filter((r) => r.alerts.length > 0).length,
    commonAlerts: top(alertCount).map(([alert, n]) => ({ alert, students: n })),
    hardCourses: top(courseCount).map(([course, n]) => ({ course, students: n })),
  };
}

/** A student's own view of what their school's advising office can see (shown on Settings, so nothing is hidden). */
export const ADVISOR_SEES_NOTICE =
  "Your advising office can see a short summary: your courses and current standing, missing assignments, and alerts such as a course below your goal. It cannot see your Advisor chats, journal, notes or files.";
