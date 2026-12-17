/**
 * The AI an institution provides for its students: one Gemini key the institution supplies, used within a monthly allowance per
 * student. Used after the student's own key and before the site's key. Pure over the database.
 */

import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { institutions, students, usageEvents } from "@/shared/db/schema";
import { recordUse, usageDay } from "@/shared/usage/usage";
import { connectionInfo, connectionSecret, setConnectionStatus } from "./connections";

/** Requests per student per calendar month when the institution has not set its own number. */
export const INSTITUTION_AI_DEFAULT_MONTHLY_CAP = 300;

export interface InstitutionAiKey {
  apiKey: string;
  institutionId: string;
  monthlyCap: number;
}

export type InstitutionAi =
  | { state: "ready"; apiKey: string; institutionId: string; institutionName: string; monthlyCap: number }
  | { state: "setting_up" | "paused" | "ended"; institutionId: string; institutionName: string; message: string };

/**
 * What a student covered by an institution gets for AI (restructure plan 7.14, D39): only the institution's own key, within
 * the allowance the institution sets. There is no fallback to the student's own key or the site's. Null for an individual.
 */
export function institutionAiFor(db: Db, studentId: string, secretKey: Buffer): InstitutionAi | null {
  const s = db
    .select({
      id: institutions.id,
      name: institutions.name,
      status: institutions.status,
      cap: institutions.aiMonthlyCapPerStudent,
      onLeave: students.onLeave,
    })
    .from(students)
    .innerJoin(institutions, eq(students.institutionId, institutions.id))
    .where(eq(students.id, studentId))
    .get();
  if (!s) return null;
  const base = { institutionId: s.id, institutionName: s.name };
  if (s.onLeave) return { ...base, state: "paused", message: "The Advisor is paused while you're on leave. It comes back when you return." };
  if (s.status === "ended" || s.status === "closed") return { ...base, state: "ended", message: `${s.name}'s license has ended.` };
  const info = connectionInfo(db, s.id, "gemini");
  if (!info?.secretSet)
    return {
      ...base,
      state: "setting_up",
      message: "Your advising office is still setting up the Advisor. It'll be ready soon.",
    };
  const apiKey = info.status === "failed" ? null : connectionSecret(db, s.id, "gemini", secretKey);
  if (!apiKey)
    return {
      ...base,
      state: "paused",
      message: `The Advisor is paused for ${s.name} right now. Your advising office has been told.`,
    };
  return { ...base, state: "ready", apiKey, monthlyCap: s.cap ?? INSTITUTION_AI_DEFAULT_MONTHLY_CAP };
}

/** The key of the institution covering this student when it is ready to use, else null. */
export function institutionAiKeyFor(db: Db, studentId: string, secretKey: Buffer): InstitutionAiKey | null {
  const ai = institutionAiFor(db, studentId, secretKey);
  return ai?.state === "ready"
    ? { apiKey: ai.apiKey, institutionId: ai.institutionId, monthlyCap: ai.monthlyCap }
    : null;
}

/** Stops the institution's AI at once (Google refused the key, billing is off, or the quota is gone). */
export function markInstitutionKeyFailed(db: Db, institutionId: string): void {
  setConnectionStatus(db, institutionId, "gemini", "failed");
}

const firstOfNextMonth = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const message = (cap: number, name: string, now: Date) =>
  `You've reached this month's Advisor limit from ${name} (${cap} requests). It resets on ${firstOfNextMonth(now)}.`;

/** Checks the student's monthly allowance on their institution's key and, when there is room, counts this use. */
export function claimInstitutionAi(
  db: Db,
  studentId: string,
  monthlyCap: number,
  now: Date = new Date(),
  institutionName = "your institution",
): { ok: true } | { ok: false; message: string } {
  const month = usageDay(now).slice(0, 7) + "-01";
  const used =
    db
      .select({ n: sql<number>`coalesce(sum(${usageEvents.count}), 0)` })
      .from(usageEvents)
      .where(
        and(eq(usageEvents.studentId, studentId), eq(usageEvents.feature, "school-ai"), gte(usageEvents.day, month)),
      )
      .get()?.n ?? 0;
  if (used >= monthlyCap) return { ok: false, message: message(monthlyCap, institutionName, now) };
  recordUse(db, studentId, "school-ai", now);
  return { ok: true };
}
