/**
 * Seat capacity and onboarding progress for a school. Seats = students covered by the school. No Next imports.
 */

import { count, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import type { Conn } from "@/shared/semesters/semesters";
import { schoolAdvisors, schoolConnections, schools, students } from "@/shared/db/schema";

export interface Capacity {
  used: number;
  limit: number | null;
  full: boolean;
  /** 80% or more of the limit. */
  nearLimit: boolean;
}

export function seatsUsed(db: Conn, schoolId: string): number {
  return db.select({ n: count() }).from(students).where(eq(students.schoolId, schoolId)).get()?.n ?? 0;
}

export function capacityOf(db: Conn, schoolId: string): Capacity {
  const limit = db.select({ l: schools.seatLimit }).from(schools).where(eq(schools.id, schoolId)).get()?.l ?? null;
  const used = seatsUsed(db, schoolId);
  return {
    used,
    limit,
    full: limit !== null && used >= limit,
    nearLimit: limit !== null && limit > 0 && used / limit >= 0.8,
  };
}

export function setSeatLimit(db: Db, schoolId: string, limit: number | null): void {
  const clean = limit === null ? null : Math.max(0, Math.min(Math.floor(limit), 1_000_000));
  db.update(schools).set({ seatLimit: clean }).where(eq(schools.id, schoolId)).run();
}

export type StepId = "capacity" | "sso" | "gemini" | "canvas" | "workday" | "advisors" | "agreement" | "live";
export interface SetupStep {
  id: StepId;
  label: string;
  done: boolean;
  /** Optional steps do not block going live. */
  optional: boolean;
}

/** The onboarding checklist for a school, derived from what is stored (nothing is saved separately). */
export function setupSteps(db: Db, schoolId: string): SetupStep[] {
  const school = db.select().from(schools).where(eq(schools.id, schoolId)).get();
  if (!school) return [];
  const conns = new Map(
    db
      .select()
      .from(schoolConnections)
      .where(eq(schoolConnections.schoolId, schoolId))
      .all()
      .map((c) => [c.kind, c.status]),
  );
  const advisors =
    db.select({ n: count() }).from(schoolAdvisors).where(eq(schoolAdvisors.schoolId, schoolId)).get()?.n ?? 0;
  const ok = (k: "sso" | "gemini" | "canvas" | "workday") => conns.get(k) === "ok";
  return [
    {
      id: "capacity",
      label: "Seat limit and email domains",
      done: school.seatLimit !== null && !!school.emailDomains,
      optional: false,
    },
    { id: "sso", label: "School sign-in (SSO) tested", done: ok("sso"), optional: false },
    { id: "gemini", label: "School AI key tested", done: ok("gemini"), optional: true },
    { id: "canvas", label: "Canvas connection tested", done: ok("canvas"), optional: true },
    { id: "workday", label: "Workday report tested", done: ok("workday"), optional: true },
    { id: "advisors", label: "At least one advisor added", done: advisors > 0, optional: false },
    { id: "agreement", label: "Data agreement signed", done: school.advisorViewEnabled, optional: false },
    { id: "live", label: "Live", done: school.status !== "pilot" || school.advisorViewEnabled, optional: false },
  ];
}
