import "server-only";
import { notFound, redirect } from "next/navigation";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import type { Institution } from "@/shared/institution/institutions";
import { staffInstitutionFor, type StaffMember } from "@/shared/institution/staff";
import { advisorInstitutionFor } from "@/shared/institution/advisor";
import { advises } from "@/shared/institution/assignments";
import { recordEvent } from "@/shared/institution/events";
import { getInstitution } from "@/shared/institution/institutions";
import { requireOwner } from "./admin";
import { supportInstitutionId } from "./support-cookie";
import { currentSession } from "./session";

/**
 * The role guards (restructure plan, section 6). Every page and every server action calls the guard for its role; hiding
 * a menu item is never the check. The wrong role gets a plain 404 (so a page doesn't announce itself), except that a
 * student account reaching a staff page, or a staff account reaching a student page, is sent to its own home when it
 * is just a stray bookmark. All of them read cookies, so render callers inside <Suspense>.
 */

/** A signed-in student account (with its student record). Staff accounts are sent to their own home. */
export const requireStudent = getCurrentStudent;

/** The site owner. */
export { requireOwner };

export interface StaffContext {
  accountId: string;
  username: string;
  institution: Institution;
  staff: StaffMember;
  /** The site owner looking in read only, not a real staff account. Every write refuses. */
  support?: boolean;
}

/** True while the institution is closing, or while the owner is only looking in. Every staff write checks this. */
export const staffReadOnly = (me: StaffContext) => !!me.support || me.institution.status === "closing";

/**
 * The signed-in staff account and its staff row, whatever its status (pending, active or removed). Signed out goes to sign-in,
 * an unconfirmed email to /verify-email, and anyone who is not staff gets a 404.
 */
export async function currentStaff(): Promise<StaffContext> {
  const session = await currentSession();
  if (!session) redirect("/login");
  if (!session.emailVerified) redirect("/verify-email");
  const viewing = session.isOwner ? await supportInstitutionId() : null;
  if (viewing) return supportContext(session, viewing);
  if (session.role !== "staff") notFound();
  const found = staffInstitutionFor(db, session.accountId);
  if (!found) notFound();
  return {
    accountId: session.accountId,
    username: session.username,
    institution: found.institution,
    staff: found.staff,
  };
}

/** The owner's read-only look at an institution, shown as an Administrator. Each page view is written to the institution's record. */
function supportContext(session: { accountId: string; username: string }, institutionId: string): StaffContext {
  const institution = getInstitution(db, institutionId);
  if (!institution) notFound();
  recordEvent(db, institution.id, "support.viewed", "Support");
  return {
    accountId: session.accountId,
    username: session.username,
    institution,
    support: true,
    staff: {
      accountId: session.accountId,
      institutionId: institution.id,
      role: "administrator",
      isPrimary: false,
      advises: false,
      status: "active",
      title: "Support",
    },
  };
}

/** Active staff of an institution whose license has not ended. A pending or removed account gets a 404. */
export async function requireStaff(): Promise<StaffContext> {
  const me = await currentStaff();
  if (me.staff.status !== "active") notFound();
  return me;
}

/** An active staff member who advises students (an Advisor, or an Administrator who also advises). */
export async function requireAdvisorRole(): Promise<StaffContext> {
  const me = await requireStaff();
  if (!me.staff.advises) notFound();
  return me;
}

/** An active Administrator of the institution. (The site owner uses the Owner pages, not this one.) */
export async function requireAdministrator(): Promise<StaffContext> {
  const me = await requireStaff();
  if (me.staff.role !== "administrator") notFound();
  return me;
}

/** Where a staff account lands after signing in. */
export function staffHome(staff: Pick<StaffMember, "role" | "status" | "advises">): string {
  if (staff.status !== "active") return "/advising/pending";
  return staff.role === "administrator" ? "/institution" : "/advising";
}

/**
 * An active advisor who is this student's current advisor, with the data agreement on. Anyone else gets a 404, so a page
 * about one student never says whether the student exists. (Administrators who don't advise the student are refused too.)
 */
export async function requireAdvisorOf(studentId: string): Promise<StaffContext> {
  const me = await requireAdvisorRole();
  if (!advisorInstitutionFor(db, me.accountId) || !advises(db, me.accountId, studentId)) notFound();
  return me;
}
