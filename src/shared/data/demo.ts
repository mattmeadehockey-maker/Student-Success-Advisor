import "server-only";
import { eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { PEEK_DEMO_COOKIE, VISITOR_DEMO_COOKIE } from "@/shared/auth/constants";
import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";
import { accounts, students, type Student } from "@/shared/db/schema";
import { buildSeedData } from "@/shared/db/seed-data";
import { createEmptyVisitorDemo, createVisitorDemo, findDemoStudentRow, isVisitorDemo } from "@/shared/data/demo-store";
import { writeSeed } from "@/shared/db/seed-write";
import { deleteStudentUploads } from "@/features/courses/syllabus/uploads";
import { clearStatsCache } from "@/shared/stats/memo";

/**
 * Demo mode: an admin can browse a seeded "Demo Student" (fake classes) instead of their own data, to show
 * the site to friends. The demo student is a throwaway row in the same database; an httpOnly cookie says
 * which one. Nothing of the admin's real data is touched, and the demo rows are deleted on exit.
 */
export const DEMO_COOKIE = "ssa_demo";

/** A demo student has the demo name and no sign-in account; real students always have an account. */
function findDemoStudent(id: string): Student | undefined {
  return findDemoStudentRow(db, id);
}

/**
 * Demo for visitors who aren't signed in (opened from /demo). Its own cookie, so it never mixes with the admin's demo
 * mode. The cookie lasts a day, like the demo data it points at.
 */
export const VISITOR_DEMO_COOKIE_MAX_AGE_S = 24 * 60 * 60;

/** The demo student this visitor opened, or undefined. Only a row that really is a visitor demo is honoured. */
export async function visitorDemoStudent(): Promise<Student | undefined> {
  const id = (await cookies()).get(VISITOR_DEMO_COOKIE)?.value;
  const student = id ? findDemoStudent(id) : undefined;
  return student && isVisitorDemo(student) ? student : undefined;
}

/**
 * The demo a signed-in student chose to look around (the "Look around a demo" link), or undefined. Only a row that
 * really is a visitor demo is honoured, so a forged cookie can't point at anyone's real data.
 */
export async function peekDemoStudent(): Promise<Student | undefined> {
  const id = (await cookies()).get(PEEK_DEMO_COOKIE)?.value;
  const student = id ? findDemoStudent(id) : undefined;
  return student && isVisitorDemo(student) ? student : undefined;
}

/** Whether a signed-in student is looking around the demo (for the banner and to keep Settings closed). */
export async function isPeekingDemo(): Promise<boolean> {
  return (await currentSession()) !== null && (await peekDemoStudent()) !== undefined;
}

/** Whether a demo is on screen for someone without their own data: a signed-out visitor, or a student peeking. */
export async function isVisitorDemoActive(): Promise<boolean> {
  const session = await currentSession();
  return session ? (await peekDemoStudent()) !== undefined : (await visitorDemoStudent()) !== undefined;
}

/** Seeds a demo for a visitor, leaving every other demo alone, and returns its id. */
export function startVisitorDemo(timezone: string): string {
  return createVisitorDemo(db, timezone);
}

/** Seeds a brand-new empty demo account (no courses, setup not done) and returns its id. */
export function startEmptyDemo(timezone: string): string {
  return createEmptyVisitorDemo(db, timezone);
}

/** Whether any demo is on screen: the admin's demo mode, a signed-out visitor's, or a signed-in student's peek. */
export async function isAnyDemoActive(): Promise<boolean> {
  return (await isDemoActive()) || (await isVisitorDemoActive());
}

/** Whether this browser is in demo mode. For the banner and the Admin page; never redirects. */
export async function isDemoActive(): Promise<boolean> {
  const session = await currentSession();
  return (await activeDemoStudent(session?.isAdmin === true)) !== undefined;
}

/**
 * The demo student the browser is viewing, or undefined. Only honoured for admins, and only for a row that
 * really is a demo student, so a forged cookie can't point at anyone's real data.
 */
export async function activeDemoStudent(isAdmin: boolean): Promise<Student | undefined> {
  if (!isAdmin) return undefined;
  const id = (await cookies()).get(DEMO_COOKIE)?.value;
  return id ? findDemoStudent(id) : undefined;
}

/** Deletes every demo student (rows cascade; uploads are on disk, outside the cascade). */
export async function deleteDemoStudents(): Promise<void> {
  const ids = db
    .select({ id: students.id })
    .from(students)
    .leftJoin(accounts, eq(accounts.studentId, students.id))
    .where(isNull(accounts.id))
    .all()
    .map((r) => r.id);
  for (const id of ids) {
    const demo = findDemoStudent(id);
    if (!demo || isVisitorDemo(demo)) continue; // visitors' demos are removed by the hourly cleanup, not here
    db.delete(students).where(eq(students.id, id)).run();
    clearStatsCache(id);
    await deleteStudentUploads(id);
  }
}

/** Replaces any old demo data with a fresh seeded student, and returns its id. */
export async function createDemoStudent(timezone: string): Promise<string> {
  await deleteDemoStudents();
  const data = buildSeedData();
  data.student.timezone = timezone;
  return writeSeed(db, data);
}
