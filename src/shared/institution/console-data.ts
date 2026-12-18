/** What the Administrator console reads (restructure plan 7.7). Pure over the database. */

import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, adminEvents, institutions, students } from "@/shared/db/schema";
import { setupSteps, type StepId } from "./capacity";

export interface InstitutionStudent {
  id: string;
  name: string;
  email: string | null;
  joinedAt: Date;
  onLeave: boolean;
  graduationDate: Date | null;
  graduationDateSource: string | null;
}

/** An institution's students, newest first. Names and emails only: nothing about their grades. */
export function listInstitutionStudents(db: Db, institutionId: string): InstitutionStudent[] {
  return db
    .select({
      id: students.id,
      name: students.name,
      email: accounts.email,
      joinedAt: students.createdAt,
      onLeave: students.onLeave,
      graduationDate: students.graduationDate,
      graduationDateSource: students.graduationDateSource,
    })
    .from(students)
    .leftJoin(accounts, eq(accounts.studentId, students.id))
    .where(eq(students.institutionId, institutionId))
    .orderBy(desc(students.createdAt))
    .all();
}

/** Whether the data agreement is on, which is what lets any staff see a student's name. */
export function agreementOn(db: Db, institutionId: string): boolean {
  return !!db
    .select({ on: institutions.advisorViewEnabled })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .get()?.on;
}

/** The Overview checklist, with the Administrator's own wording (plan 7.2). A step the Owner does is marked so. */
export function checklist(
  db: Db,
  institutionId: string,
): { id: StepId; label: string; done: boolean; optional: boolean; owner: boolean }[] {
  return setupSteps(db, institutionId)
    .filter((s) => s.id !== "live" && s.id !== "workday" && s.id !== "canvas")
    .map((s) => ({
      id: s.id,
      label:
        s.id === "gemini"
          ? "Add your AI key (the Advisor works for your students once it's added)"
          : s.id === "agreement"
            ? "Data agreement signed (we do this step)"
            : s.id === "capacity"
              ? "Seat limit and email domain set (we do this step)"
              : s.id === "advisors"
                ? "Approve at least one advisor"
                : s.label,
      done: s.done,
      optional: s.id === "gemini" ? false : s.optional,
      owner: s.id === "agreement" || s.id === "capacity",
    }));
}

/** The latest owner-log lines that name this institution (its people see only these, never the whole log). */
export function recentEvents(db: Db, institutionName: string, limit = 10) {
  return db
    .select({ at: adminEvents.createdAt, action: adminEvents.action })
    .from(adminEvents)
    .where(and(eq(adminEvents.target, institutionName)))
    .orderBy(desc(adminEvents.createdAt))
    .limit(limit)
    .all();
}
