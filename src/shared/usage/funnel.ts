/**
 * The activation funnel for the Admin scoreboard: how many new students got through each early step, read from tables
 * the app already keeps. Counts only, nobody named. Pure (takes the database), so tests run it on an in-memory one.
 *
 * Steps can happen in any order (someone may add a Gemini key before linking Canvas), so every row counts the students
 * who did that thing. "Not yet" is how many students who confirmed their email have not done it (for the email step
 * itself, how many signed up and never confirmed), which is where the next thing to fix usually is. Admins and demo
 * students are left out: demo students have no account.
 */

import { and, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, studentIntegrations, syllabusDocs, usageEvents } from "@/shared/db/schema";
import { usageDay } from "./usage";

export const FUNNEL_STEPS = [
  { key: "signedUp", label: "Signed up" },
  { key: "confirmed", label: "Confirmed their email" },
  { key: "syllabus", label: "Applied a first syllabus" },
  { key: "canvas", label: "Linked Canvas or a calendar" },
  { key: "gemini", label: "Added a Gemini key" },
  { key: "asked", label: "Asked the Advisor a question" },
  { key: "cameBack", label: "Came back a week or more after joining" },
] as const;
export type FunnelKey = (typeof FUNNEL_STEPS)[number]["key"];

export interface FunnelRow {
  key: FunnelKey;
  label: string;
  /** Students who did this. */
  count: number;
  /** Share of everyone who signed up, 0 to 100 (null when nobody has). */
  percent: number | null;
  /** Confirmed students who have not done this step; for "confirmed", sign-ups who have not (null for the first row). */
  notYet: number | null;
}

export interface FunnelCohort {
  rows: FunnelRow[];
  /** Students who joined at least 7 days ago, the only ones who could have come back. */
  oldEnough: number;
}

export interface ActivationFunnel {
  allTime: FunnelCohort;
  last30: FunnelCohort;
}

const DAY_MS = 24 * 60 * 60_000;
type Flags = Record<FunnelKey, boolean>;

function cohort(students: { joinedAt: Date; flags: Flags }[], now: Date): FunnelCohort {
  const total = students.length;
  const rows = FUNNEL_STEPS.map((step, i): FunnelRow => {
    const count = students.filter((s) => s.flags[step.key]).length;
    const base: FunnelKey = step.key === "confirmed" ? "signedUp" : "confirmed";
    return {
      key: step.key,
      label: step.label,
      count,
      percent: total === 0 ? null : Math.round((count / total) * 100),
      notYet: i === 0 ? null : students.filter((s) => s.flags[base] && !s.flags[step.key]).length,
    };
  });
  const oldEnough = students.filter((s) => now.getTime() - s.joinedAt.getTime() >= 7 * DAY_MS).length;
  return { rows, oldEnough };
}

export function activationFunnel(db: Db, now: Date = new Date()): ActivationFunnel {
  const people = db
    .select({
      studentId: sql<string>`${accounts.studentId}`,
      createdAt: accounts.createdAt,
      emailVerifiedAt: accounts.emailVerifiedAt,
    })
    .from(accounts)
    .where(eq(accounts.isOwner, false))
    .all();
  const ids = people.map((p) => p.studentId);
  if (ids.length === 0) {
    const empty = cohort([], now);
    return { allTime: empty, last30: empty };
  }

  const syllabus = new Set(
    db
      .select({ id: syllabusDocs.studentId })
      .from(syllabusDocs)
      .where(and(inArray(syllabusDocs.studentId, ids), isNotNull(syllabusDocs.confirmedAt)))
      .all()
      .map((r) => r.id),
  );
  const integrations = db
    .select({
      id: studentIntegrations.studentId,
      token: studentIntegrations.canvasTokenEnc,
      ics: studentIntegrations.canvasIcsUrlEnc,
      gemini: studentIntegrations.geminiKeyEnc,
    })
    .from(studentIntegrations)
    .where(
      and(
        inArray(studentIntegrations.studentId, ids),
        or(
          isNotNull(studentIntegrations.canvasTokenEnc),
          isNotNull(studentIntegrations.canvasIcsUrlEnc),
          isNotNull(studentIntegrations.geminiKeyEnc),
        ),
      ),
    )
    .all();
  const canvas = new Set(integrations.filter((r) => r.token || r.ics).map((r) => r.id));
  const gemini = new Set(integrations.filter((r) => r.gemini).map((r) => r.id));

  const usage = db
    .select({ id: usageEvents.studentId, feature: usageEvents.feature, day: usageEvents.day })
    .from(usageEvents)
    .where(inArray(usageEvents.studentId, ids))
    .all();
  const asked = new Set(usage.filter((u) => u.feature === "chat").map((u) => u.id));
  const lastUseDay = new Map<string, string>();
  for (const u of usage) if (u.day > (lastUseDay.get(u.id) ?? "")) lastUseDay.set(u.id, u.day);

  const students = people.map((p) => {
    const week2 = usageDay(new Date(p.createdAt.getTime() + 7 * DAY_MS));
    const flags: Flags = {
      signedUp: true,
      confirmed: p.emailVerifiedAt !== null,
      syllabus: syllabus.has(p.studentId),
      canvas: canvas.has(p.studentId),
      gemini: gemini.has(p.studentId),
      asked: asked.has(p.studentId),
      cameBack: (lastUseDay.get(p.studentId) ?? "") >= week2,
    };
    return { joinedAt: p.createdAt, flags };
  });

  const since = now.getTime() - 30 * DAY_MS;
  return {
    allTime: cohort(students, now),
    last30: cohort(
      students.filter((s) => s.joinedAt.getTime() >= since),
      now,
    ),
  };
}
