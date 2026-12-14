/**
 * What a person sees before they join a school: its name, whether school sign-in is set up, and which school an
 * invite code belongs to. Reads only, no Next imports, so tests use an in-memory database.
 */

import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { invites } from "@/shared/db/schema";
import { hashCode, normalizeCode } from "@/shared/auth/invites";
import { connectionInfo } from "./connections";
import { listSchools } from "./schools";

export interface JoinInfo {
  id: string;
  name: string;
  /** School sign-in (Microsoft) is saved for this school. */
  ssoReady: boolean;
}

/** A school that can take new people, or null (unknown or license ended). */
export function joinInfo(db: Db, schoolId: string): JoinInfo | null {
  const school = listSchools(db).find((s) => s.id === schoolId);
  if (!school || school.status === "ended") return null;
  return { id: school.id, name: school.name, ssoReady: !!connectionInfo(db, school.id, "sso")?.secretSet };
}

/** The school a still-usable invite code would put the new student in, without spending it. */
export function inviteSchoolName(db: Db, typed: string, now: Date = new Date()): string | null {
  if (!normalizeCode(typed)) return null;
  const row = db
    .select({ schoolId: invites.schoolId })
    .from(invites)
    .where(and(eq(invites.codeHash, hashCode(typed)), isNull(invites.usedAt), gt(invites.expiresAt, now)))
    .get();
  return row?.schoolId ? (joinInfo(db, row.schoolId)?.name ?? null) : null;
}
