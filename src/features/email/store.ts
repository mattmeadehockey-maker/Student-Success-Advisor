/** Reads and writes the email engine's tables. No Next imports (the engine runs from the server's timer). */

import { randomBytes } from "node:crypto";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { emailPreferences, emailSends, emailSuppressions } from "@/shared/db/schema";
import type { Cadence } from "./kinds";
import type { PolicyPrefs, SentRecord } from "./policy";
import type { SendStatus } from "./types";

export type EmailPrefsRow = typeof emailPreferences.$inferSelect;

const newToken = () => randomBytes(24).toString("hex");

/** The student's email preferences, made with the defaults the first time they are needed. */
export function ensurePrefs(db: Db, studentId: string): EmailPrefsRow {
  const existing = db.select().from(emailPreferences).where(eq(emailPreferences.studentId, studentId)).get();
  if (existing) return existing;
  db.insert(emailPreferences).values({ studentId, token: newToken() }).onConflictDoNothing().run();
  return db.select().from(emailPreferences).where(eq(emailPreferences.studentId, studentId)).get()!;
}

export const toPolicyPrefs = (r: EmailPrefsRow): PolicyPrefs => ({
  cadence: r.cadence as Cadence,
  kindsOff: r.kindsOff,
  pausedUntil: r.pausedUntil,
  unsubscribedAt: r.unsubscribedAt,
  recapDay: r.recapDay,
  recapHour: r.recapHour,
});

/** What was sent (or, in a dry run, pretended) to this student since `since`. */
export function loadHistory(db: Db, studentId: string, since: Date, includeDryRun: boolean): SentRecord[] {
  const statuses: SendStatus[] = includeDryRun ? ["sent", "dry_run"] : ["sent"];
  return db
    .select({ kind: emailSends.kind, dedupeKey: emailSends.dedupeKey, at: emailSends.createdAt })
    .from(emailSends)
    .where(
      and(eq(emailSends.studentId, studentId), inArray(emailSends.status, statuses), gte(emailSends.createdAt, since)),
    )
    .all();
}

/** Every dedupe key ever sent to this student for the given kinds (so a once-ever email never repeats). */
export function sentKeys(db: Db, studentId: string, kinds: string[], includeDryRun: boolean): Set<string> {
  const statuses: SendStatus[] = includeDryRun ? ["sent", "dry_run"] : ["sent"];
  return new Set(
    db
      .select({ k: emailSends.dedupeKey })
      .from(emailSends)
      .where(
        and(eq(emailSends.studentId, studentId), inArray(emailSends.kind, kinds), inArray(emailSends.status, statuses)),
      )
      .all()
      .map((r) => r.k),
  );
}

export function isSuppressed(db: Db, email: string): boolean {
  return !!db.select().from(emailSuppressions).where(eq(emailSuppressions.email, email.toLowerCase())).get();
}

export function suppress(db: Db, email: string, reason: "bounce" | "complaint" | "manual"): void {
  db.insert(emailSuppressions)
    .values({ email: email.toLowerCase(), reason })
    .onConflictDoUpdate({ target: emailSuppressions.email, set: { reason } })
    .run();
}

export interface SendRow {
  /** Chosen up front so the links inside the email can name this send. */
  id?: string;
  studentId: string;
  kind: string;
  dedupeKey: string;
  status: SendStatus;
  skipReason?: string | null;
  subject?: string | null;
  facts?: string[] | null;
  campaignId?: string | null;
  at: Date;
}

/** Writes one row. Returns false when that dedupe key already exists (so nothing was written). */
export function insertSend(db: Db, r: SendRow): boolean {
  const res = db
    .insert(emailSends)
    .values({
      ...(r.id ? { id: r.id } : {}),
      studentId: r.studentId,
      kind: r.kind,
      dedupeKey: r.dedupeKey,
      status: r.status,
      skipReason: r.skipReason ?? null,
      subject: r.subject ?? null,
      facts: r.facts ?? null,
      campaignId: r.campaignId ?? null,
      createdAt: r.at,
      sentAt: r.status === "sent" ? r.at : null,
    })
    .onConflictDoNothing()
    .run();
  return res.changes > 0;
}

/** After a failed send: frees the dedupe key (so a later tick may try again) and marks the row failed. */
export function markFailed(db: Db, dedupeKey: string, at: Date): void {
  db.update(emailSends)
    .set({ status: "failed", dedupeKey: `${dedupeKey}:failed:${at.getTime()}`, sentAt: null })
    .where(eq(emailSends.dedupeKey, dedupeKey))
    .run();
}

/** How many times a send with this key failed in the last day (stops a broken provider causing a retry storm). */
export function recentFailures(db: Db, dedupeKey: string, now: Date): number {
  const escaped = dedupeKey.replace(/[%_\\]/g, (c) => `\\${c}`);
  return (
    db
      .select({ n: sql<number>`count(*)` })
      .from(emailSends)
      .where(
        and(
          sql`${emailSends.dedupeKey} like ${`${escaped}:failed:%`} escape '\\'`,
          gte(emailSends.createdAt, new Date(now.getTime() - 24 * 3_600_000)),
        ),
      )
      .get()?.n ?? 0
  );
}

/** Remembers the provider's id for a sent message, so the delivery webhook can find the row. */
export function setResendId(db: Db, dedupeKey: string, resendId: string): void {
  db.update(emailSends).set({ resendId }).where(eq(emailSends.dedupeKey, dedupeKey)).run();
}
