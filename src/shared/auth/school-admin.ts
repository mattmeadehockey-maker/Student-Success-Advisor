import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/shared/db/client";
import { listSchools, type School } from "@/shared/school/schools";
import { requireAdmin } from "./admin";

/**
 * The signed-in admin and the school they are managing, or a 404. Every per-school admin page and action goes
 * through this with the school id from the address, so a school's own administrators can later be let in here (an
 * advisor flagged as admin for exactly that school) without touching the pages. Today only the platform admin
 * passes. Reads cookies, so render callers inside <Suspense>.
 */
export async function requireSchoolAdmin(
  schoolId: string,
): Promise<{ accountId: string; username: string; school: School }> {
  const me = await requireAdmin();
  const school = listSchools(db).find((s) => s.id === schoolId);
  if (!school) notFound();
  return { ...me, school };
}
