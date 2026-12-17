/**
 * Seat capacity and onboarding progress for an institution. Seats = students covered by the institution. No Next imports.
 */

import { and, count, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import type { Conn } from "@/shared/semesters/semesters";
import { institutionStaff, institutionConnections, institutions, students } from "@/shared/db/schema";

export interface Capacity {
  used: number;
  limit: number | null;
  full: boolean;
  /** 80% or more of the limit. */
  nearLimit: boolean;
}

export function seatsUsed(db: Conn, institutionId: string): number {
  return (
    db
      .select({ n: count() })
      .from(students)
      .where(and(eq(students.institutionId, institutionId), eq(students.onLeave, false)))
      .get()?.n ?? 0
  );
}

export function capacityOf(db: Conn, institutionId: string): Capacity {
  const limit =
    db.select({ l: institutions.seatLimit }).from(institutions).where(eq(institutions.id, institutionId)).get()?.l ??
    null;
  const used = seatsUsed(db, institutionId);
  return {
    used,
    limit,
    full: limit !== null && used >= limit,
    nearLimit: limit !== null && limit > 0 && used / limit >= 0.8,
  };
}

export function setSeatLimit(db: Db, institutionId: string, limit: number | null): void {
  const clean = limit === null ? null : Math.max(0, Math.min(Math.floor(limit), 1_000_000));
  db.update(institutions).set({ seatLimit: clean }).where(eq(institutions.id, institutionId)).run();
}

export type StepId = "capacity" | "sso" | "gemini" | "canvas" | "workday" | "advisors" | "agreement" | "live";
export interface SetupStep {
  id: StepId;
  label: string;
  done: boolean;
  /** Optional steps do not block going live. */
  optional: boolean;
}

/** The onboarding checklist for an institution, derived from what is stored (nothing is saved separately). */
export function setupSteps(db: Db, institutionId: string): SetupStep[] {
  const institution = db.select().from(institutions).where(eq(institutions.id, institutionId)).get();
  if (!institution) return [];
  const conns = new Map(
    db
      .select()
      .from(institutionConnections)
      .where(eq(institutionConnections.institutionId, institutionId))
      .all()
      .map((c) => [c.kind, c.status]),
  );
  const advisors =
    db
      .select({ n: count() })
      .from(institutionStaff)
      .where(
        and(
          eq(institutionStaff.institutionId, institutionId),
          eq(institutionStaff.status, "active"),
          eq(institutionStaff.advises, true),
        ),
      )
      .get()?.n ?? 0;
  const ok = (k: "sso" | "gemini" | "canvas" | "workday") => conns.get(k) === "ok";
  return [
    {
      id: "capacity",
      label: "Seat limit and email domains",
      done: institution.seatLimit !== null && !!institution.emailDomains,
      optional: false,
    },
    { id: "sso", label: "School sign-in (SSO) tested", done: ok("sso"), optional: false },
    { id: "gemini", label: "Institution AI key tested", done: ok("gemini"), optional: true },
    { id: "canvas", label: "Canvas connection tested", done: ok("canvas"), optional: true },
    { id: "workday", label: "Workday report tested", done: ok("workday"), optional: true },
    { id: "advisors", label: "At least one advisor added", done: advisors > 0, optional: false },
    { id: "agreement", label: "Data agreement signed", done: institution.advisorViewEnabled, optional: false },
    {
      id: "live",
      label: "Live",
      done: institution.status !== "pilot" || institution.advisorViewEnabled,
      optional: false,
    },
  ];
}
