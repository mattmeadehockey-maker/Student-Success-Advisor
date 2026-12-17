/**
 * What a person sees before they join an institution: its name, whether school sign-in is set up, and which institution an
 * invite code belongs to. Reads only, no Next imports, so tests use an in-memory database.
 */

import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { invites } from "@/shared/db/schema";
import { hashCode, normalizeCode } from "@/shared/auth/invites";
import { connectionInfo } from "./connections";
import { listInstitutions } from "./institutions";

export interface JoinInfo {
  id: string;
  name: string;
  /** School sign-in (Microsoft) is saved for this institution. */
  ssoReady: boolean;
}

/** An institution that can take new people, or null (unknown or license ended). */
export function joinInfo(db: Db, institutionId: string): JoinInfo | null {
  const institution = listInstitutions(db).find((s) => s.id === institutionId);
  if (!institution || institution.status === "ended" || institution.status === "closing" || institution.status === "closed") return null;
  return {
    id: institution.id,
    name: institution.name,
    ssoReady: !!connectionInfo(db, institution.id, "sso")?.secretSet,
  };
}

/** The institution an invite code belongs to, used or not (to tell its Administrators when the seats ran out). */
export function inviteCodeInstitutionId(db: Db, typed: string): string | null {
  if (!normalizeCode(typed)) return null;
  return (
    db
      .select({ id: invites.institutionId })
      .from(invites)
      .where(eq(invites.codeHash, hashCode(typed)))
      .get()?.id ?? null
  );
}

/** The institution a still-usable invite code would put the new student in, without spending it. */
export function inviteInstitutionName(db: Db, typed: string, now: Date = new Date()): string | null {
  if (!normalizeCode(typed)) return null;
  const row = db
    .select({ institutionId: invites.institutionId })
    .from(invites)
    .where(and(eq(invites.codeHash, hashCode(typed)), isNull(invites.usedAt), gt(invites.expiresAt, now)))
    .get();
  return row?.institutionId ? (joinInfo(db, row.institutionId)?.name ?? null) : null;
}
