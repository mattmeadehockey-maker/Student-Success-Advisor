import "server-only";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { courses } from "@/shared/db/schema";
import { getCurrentStudent } from "@/shared/data/courses";
import { advisorInstitutionFor } from "@/shared/institution/advisor";
import type { Institution } from "@/shared/institution/institutions";
import { currentSession } from "./session";

/**
 * The institution the signed-in account advises for, or a 404 for everyone else (so the page doesn't announce itself).
 * Every advisor page and action calls this; hiding the menu item is not the check. Needs the institution's advisor view to
 * be on. Reads cookies, so render callers inside <Suspense>.
 */
export async function requireAdvisor(): Promise<{ accountId: string; institution: Institution }> {
  await getCurrentStudent(); // signed out → sign-in page; unconfirmed email → /verify-email
  const session = await currentSession();
  const institution = session ? advisorInstitutionFor(db, session.accountId) : null;
  if (!session || !institution) notFound();
  return { accountId: session.accountId, institution };
}

/** The advisor's institution for the menu item; null when the account is not an active advisor. Never throws or redirects. */
export async function isAdvisorSession(): Promise<Institution | null> {
  const session = await currentSession();
  return session ? advisorInstitutionFor(db, session.accountId) : null;
}

/** An active advisor whose own student record has no courses: the app shows them the office view and little else. */
export async function isOfficeOnlySession(): Promise<boolean> {
  if (!(await isAdvisorSession())) return false;
  const student = await getCurrentStudent();
  return !db.select({ id: courses.id }).from(courses).where(eq(courses.studentId, student.id)).limit(1).get();
}
