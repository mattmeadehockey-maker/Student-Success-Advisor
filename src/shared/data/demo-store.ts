/**
 * Demo students for visitors (and the admin's own demo): the database side. No Next.js here, so the hourly cleanup
 * that runs next to the app (src/features/data/lib/backup-cli.ts) can use it too.
 *
 * A demo student is a "Demo Student" row with no sign-in account. A *visitor* demo (opened from /demo by someone who
 * isn't signed in) is marked with last name "visitor", so the admin's own demo mode never deletes visitors' demos and
 * the other way round.
 */

import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, students, type Student } from "@/shared/db/schema";
import { DEMO_STUDENT_NAME, buildSeedData } from "@/shared/db/seed-data";
import { writeSeed } from "@/shared/db/seed-write";

/** Marks a demo opened by a visitor. Real students always have an account, so this never touches a real row. */
export const VISITOR_DEMO_MARK = "visitor";

/** How long a visitor's demo lives before the hourly cleanup removes it. */
export const VISITOR_DEMO_MAX_AGE_MS = 24 * 60 * 60_000;

/** The demo student with this id, or undefined: only a row named like the demo and with no account counts. */
export function findDemoStudentRow(db: Db, id: string): Student | undefined {
  const student = db.select().from(students).where(eq(students.id, id)).get();
  if (!student || student.name !== DEMO_STUDENT_NAME) return undefined;
  const hasAccount = db.select({ id: accounts.id }).from(accounts).where(eq(accounts.studentId, id)).get();
  return hasAccount ? undefined : student;
}

/** A demo of a brand-new account: no courses, setup not done, so the setup wizard and the empty pages show. */
export function createEmptyVisitorDemo(db: Db, timezone: string): string {
  return db
    .insert(students)
    .values({ name: DEMO_STUDENT_NAME, lastName: VISITOR_DEMO_MARK, timezone, onboardingDoneAt: null })
    .returning({ id: students.id })
    .get().id;
}

export function isVisitorDemo(student: Student): boolean {
  return student.lastName === VISITOR_DEMO_MARK;
}

/** Seeds a fresh demo student for a visitor and returns its id. Other demos are left alone. */
export function createVisitorDemo(db: Db, timezone: string): string {
  const data = buildSeedData();
  data.student.timezone = timezone;
  const id = writeSeed(db, data);
  db.update(students).set({ lastName: VISITOR_DEMO_MARK }).where(eq(students.id, id)).run();
  return id;
}

/** Deletes visitor demos older than the limit (their rows go with them). Returns how many were removed. */
export function deleteStaleVisitorDemos(
  db: Db,
  now: Date = new Date(),
  maxAgeMs: number = VISITOR_DEMO_MAX_AGE_MS,
): number {
  const stale = db
    .select({ id: students.id })
    .from(students)
    .leftJoin(accounts, eq(accounts.studentId, students.id))
    .where(
      and(
        isNull(accounts.id),
        eq(students.name, DEMO_STUDENT_NAME),
        eq(students.lastName, VISITOR_DEMO_MARK),
        lt(students.createdAt, new Date(now.getTime() - maxAgeMs)),
      ),
    )
    .all()
    .map((r) => r.id);
  if (stale.length === 0) return 0;
  db.delete(students).where(inArray(students.id, stale)).run();
  return stale.length;
}
