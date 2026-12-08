/**
 * Feature-use counts for the Admin page. One row per student, feature and day, with a counter: no content,
 * page views, IP addresses or browser details. No cookies or Next imports, so tests run it on an in-memory database.
 */

import { sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { usageEvents } from "@/shared/db/schema";

export const USAGE_FEATURES = ["syllabus", "canvas-sync", "plan", "journal", "transcript", "chat"] as const;
export type UsageFeature = (typeof USAGE_FEATURES)[number];

export const USAGE_LABELS: Record<UsageFeature, string> = {
  syllabus: "Syllabus",
  "canvas-sync": "Canvas sync",
  plan: "Plan",
  journal: "Journal",
  transcript: "Transcript",
  chat: "Chat",
};

/** "YYYY-MM-DD" in UTC; the same day boundary for everyone keeps the counts simple. */
export const usageDay = (d: Date) => d.toISOString().slice(0, 10);

/** Counts one use. Never throws: a failed count must not break the action that called it. */
export function recordUse(db: Db, studentId: string, feature: UsageFeature, now: Date = new Date()): void {
  try {
    db.insert(usageEvents)
      .values({ studentId, feature, day: usageDay(now) })
      .onConflictDoUpdate({
        target: [usageEvents.studentId, usageEvents.feature, usageEvents.day],
        set: { count: sql`${usageEvents.count} + 1` },
      })
      .run();
  } catch {
    // Counting is best-effort.
  }
}
