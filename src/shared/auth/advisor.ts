import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/shared/db/client";
import { getCurrentStudent } from "@/shared/data/courses";
import { advisorSchoolFor } from "@/shared/school/advisor";
import type { School } from "@/shared/school/schools";
import { currentSession } from "./session";

/**
 * The school the signed-in account advises for, or a 404 for everyone else (so the page doesn't announce itself).
 * Every advisor page and action calls this; hiding the menu item is not the check. Needs the school's advisor view to
 * be on. Reads cookies, so render callers inside <Suspense>.
 */
export async function requireAdvisor(): Promise<{ accountId: string; school: School }> {
  await getCurrentStudent(); // signed out → sign-in page; unconfirmed email → /verify-email
  const session = await currentSession();
  const school = session ? advisorSchoolFor(db, session.accountId) : null;
  if (!session || !school) notFound();
  return { accountId: session.accountId, school };
}

/** The advisor's school for the menu item; null when the account is not an active advisor. Never throws or redirects. */
export async function isAdvisorSession(): Promise<School | null> {
  const session = await currentSession();
  return session ? advisorSchoolFor(db, session.accountId) : null;
}
