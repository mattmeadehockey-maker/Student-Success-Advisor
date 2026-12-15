/**
 * The AI an institution provides for its students: one Gemini key the institution supplies, used within a monthly allowance per
 * student. Used after the student's own key and before the site's key. Pure over the database.
 */

import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { institutions, students, usageEvents } from "@/shared/db/schema";
import { recordUse, usageDay } from "@/shared/usage/usage";
import { connectionInfo, connectionSecret } from "./connections";

/** Requests per student per calendar month when the institution has not set its own number. */
export const INSTITUTION_AI_DEFAULT_MONTHLY_CAP = 300;

export interface InstitutionAiKey {
  apiKey: string;
  institutionId: string;
  monthlyCap: number;
}

/** The key of the institution covering this student, or null (individual, ended license, no key, key failed its check). */
export function institutionAiKeyFor(db: Db, studentId: string, secretKey: Buffer): InstitutionAiKey | null {
  const s = db
    .select({ id: institutions.id, status: institutions.status, cap: institutions.aiMonthlyCapPerStudent })
    .from(students)
    .innerJoin(institutions, eq(students.institutionId, institutions.id))
    .where(eq(students.id, studentId))
    .get();
  if (!s || s.status === "ended") return null;
  const info = connectionInfo(db, s.id, "gemini");
  if (!info?.secretSet || info.status === "failed") return null;
  const apiKey = connectionSecret(db, s.id, "gemini", secretKey);
  return apiKey ? { apiKey, institutionId: s.id, monthlyCap: s.cap ?? INSTITUTION_AI_DEFAULT_MONTHLY_CAP } : null;
}

const message = (cap: number) =>
  `You've used this month's ${cap} AI requests from your institution. Add your own free Google key in Settings → Advanced to keep going.`;

/** Checks the student's monthly allowance on their institution's key and, when there is room, counts this use. */
export function claimInstitutionAi(
  db: Db,
  studentId: string,
  monthlyCap: number,
  now: Date = new Date(),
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
  if (used >= monthlyCap) return { ok: false, message: message(monthlyCap) };
  recordUse(db, studentId, "school-ai", now);
  return { ok: true };
}
