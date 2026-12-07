import "server-only";
import { eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { currentSession } from "@/shared/auth/session";
import { db } from "@/shared/db/client";
import { accounts, students, type Student } from "@/shared/db/schema";
import { DEMO_STUDENT_NAME, buildSeedData } from "@/shared/db/seed-data";
import { writeSeed } from "@/shared/db/seed-write";
import { replan } from "@/features/planner/plan/replan";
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
  const student = db.select().from(students).where(eq(students.id, id)).get();
  if (!student || student.name !== DEMO_STUDENT_NAME) return undefined;
  const hasAccount = db.select({ id: accounts.id }).from(accounts).where(eq(accounts.studentId, id)).get();
  return hasAccount ? undefined : student;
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
    if (!findDemoStudent(id)) continue;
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
  const id = writeSeed(db, data);
  replan(db, id);
  return id;
}
