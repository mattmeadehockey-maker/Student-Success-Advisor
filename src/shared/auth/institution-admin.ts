import "server-only";
import { notFound } from "next/navigation";
import { db } from "@/shared/db/client";
import { listInstitutions, type Institution } from "@/shared/institution/institutions";
import { requireAdmin } from "./admin";

/**
 * The signed-in admin and the institution they are managing, or a 404. Every per-institution admin page and action goes
 * through this with the institution id from the address, so an institution's own administrators can later be let in here (an
 * advisor flagged as admin for exactly that institution) without touching the pages. Today only the platform admin
 * passes. Reads cookies, so render callers inside <Suspense>.
 */
export async function requireInstitutionAdmin(
  institutionId: string,
): Promise<{ accountId: string; username: string; institution: Institution }> {
  const me = await requireAdmin();
  const institution = listInstitutions(db).find((s) => s.id === institutionId);
  if (!institution) notFound();
  return { ...me, institution };
}
