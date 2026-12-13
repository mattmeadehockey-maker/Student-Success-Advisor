/**
 * Feature-use counts for the Admin page. One row per student, feature and day, with a counter: no content,
 * page views, IP addresses or browser details. No cookies or Next imports, so tests run it on an in-memory database.
 */

import { sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { usageEvents } from "@/shared/db/schema";

/** The features that are counted today. */
export const USAGE_FEATURES = [
  "syllabus",
  "canvas-sync",
  "journal",
  "transcript",
  "chat",
  "what-if",
  "gpa",
  "notifications",
  "library",
  "saved-chat",
  "digest",
  "email-settings",
  "calendar-feed",
  "invite",
  "hosted-chat",
  "school-ai",
  "hosted-doc",
  "degree",
  "degree-plan",
  "advisor-brief",
] as const;
export type UsageFeature = (typeof USAGE_FEATURES)[number];

/** Features that went away but have rows from before ("plan"): still shown for old rows, no longer counted. */
export const LEGACY_FEATURES = ["plan"] as const;
/** Every feature name a stored row can carry. */
export const READABLE_FEATURES = [...USAGE_FEATURES, ...LEGACY_FEATURES] as const;
export type ReadableFeature = (typeof READABLE_FEATURES)[number];

/** The ones the browser reports itself, once per use (src/shared/usage/use-mark.tsx and actions.ts). */
export const VIEW_FEATURES = ["what-if", "gpa", "notifications"] as const;
export type ViewFeature = (typeof VIEW_FEATURES)[number];

export const USAGE_LABELS: Record<ReadableFeature, string> = {
  syllabus: "Syllabus",
  "canvas-sync": "Canvas sync",
  plan: "Plan (removed)",
  journal: "Journal",
  transcript: "Transcript",
  chat: "Chat",
  "what-if": "What-if",
  gpa: "GPA tab",
  notifications: "Notifications",
  library: "Library",
  "saved-chat": "Saved chats",
  digest: "Weekly email",
  "email-settings": "Email settings",
  "calendar-feed": "Calendar feed",
  invite: "Invites",
  "hosted-chat": "Included AI: chat",
  "school-ai": "School AI key",
  "hosted-doc": "Included AI: readings",
  degree: "Degree progress report",
  "degree-plan": "Degree plan draft",
  "advisor-brief": "Brief for an advisor",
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
