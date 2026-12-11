/**
 * A student's email choices: how often, which kinds, when the recap comes, pause and unsubscribe. Plain functions on
 * the database (no Next imports), used by Settings and by the unsubscribe page that works without signing in.
 *
 * The old weekly digest (src/shared/digest) still sends the recap until the new recap replaces it, so turning the
 * "Weekly recap" choice on or off also moves digest_settings.enabled. One switch, two stores, until then.
 */

import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { digestSettings, emailPreferences, emailSends } from "@/shared/db/schema";
import { setDigest } from "@/shared/digest/store";
import { CADENCES, GROUP_LABELS, kindsInGroup, type Cadence, type KindGroup } from "./kinds";
import { ensurePrefs } from "./store";

const DAY = 24 * 60 * 60_000;

export const GROUPS = Object.keys(GROUP_LABELS) as KindGroup[];

export interface EmailView {
  cadence: Cadence;
  cadenceSource: "default" | "user" | "auto" | "admin";
  groups: { group: KindGroup; label: string; description: string; on: boolean }[];
  recapDay: number;
  recapHour: number;
  pausedUntil: Date | null;
  unsubscribedAt: Date | null;
  token: string;
  recent: { subject: string; kind: string; at: Date }[];
}

export function getEmailView(db: Db, studentId: string): EmailView {
  const p = ensurePrefs(db, studentId);
  const recent = db
    .select({ subject: emailSends.subject, kind: emailSends.kind, at: emailSends.createdAt })
    .from(emailSends)
    .where(and(eq(emailSends.studentId, studentId), eq(emailSends.status, "sent")))
    .orderBy(desc(emailSends.createdAt))
    .limit(10)
    .all();
  return {
    cadence: p.cadence as Cadence,
    cadenceSource: p.cadenceSource,
    groups: GROUPS.map((g) => ({
      group: g,
      ...GROUP_LABELS[g],
      on: kindsInGroup(g).every((k) => !p.kindsOff.includes(k)),
    })),
    recapDay: p.recapDay ?? 0,
    recapHour: p.recapHour ?? 18,
    pausedUntil: p.pausedUntil && p.pausedUntil.getTime() > Date.now() ? p.pausedUntil : null,
    unsubscribedAt: p.unsubscribedAt,
    token: p.token,
    recent: recent.map((r) => ({ subject: r.subject ?? "(no subject)", kind: r.kind, at: r.at })),
  };
}

export const isCadence = (v: unknown): v is Cadence => (CADENCES as readonly string[]).includes(String(v));

function touch(db: Db, studentId: string, set: Partial<typeof emailPreferences.$inferInsert>) {
  ensurePrefs(db, studentId);
  db.update(emailPreferences)
    .set({ ...set, updatedAt: new Date() })
    .where(eq(emailPreferences.studentId, studentId))
    .run();
}

export function setCadence(db: Db, studentId: string, cadence: Cadence, source: "user" | "auto" | "admin" = "user") {
  touch(db, studentId, { cadence, cadenceSource: source });
}

/** Keeps the old digest's switch in step with the "Weekly recap" choice. */
function syncDigest(db: Db, studentId: string, recapOn: boolean) {
  const has = db.select().from(digestSettings).where(eq(digestSettings.studentId, studentId)).get();
  if (has || recapOn) setDigest(db, studentId, recapOn);
}

/** Turns exactly these groups on; every other group's kinds go in the "off" list. */
export function setGroups(db: Db, studentId: string, on: KindGroup[]) {
  const off = GROUPS.filter((g) => !on.includes(g)).flatMap(kindsInGroup);
  touch(db, studentId, { kindsOff: off });
  syncDigest(db, studentId, on.includes("recap") && !isUnsubscribed(db, studentId));
}

export function setRecapTime(db: Db, studentId: string, day: number, hour: number) {
  if (!Number.isInteger(day) || day < 0 || day > 6 || !Number.isInteger(hour) || hour < 6 || hour > 21) return false;
  touch(db, studentId, { recapDay: day, recapHour: hour });
  return true;
}

export function pauseFor(db: Db, studentId: string, days: number, now = new Date()) {
  touch(db, studentId, { pausedUntil: new Date(now.getTime() + Math.min(Math.max(days, 1), 365) * DAY) });
}

export function resume(db: Db, studentId: string) {
  touch(db, studentId, { pausedUntil: null });
}

export const isUnsubscribed = (db: Db, studentId: string) => !!ensurePrefs(db, studentId).unsubscribedAt;

/** Everything off except account email (password resets and the like). */
export function unsubscribeAll(db: Db, studentId: string, now = new Date()) {
  touch(db, studentId, { unsubscribedAt: now });
  syncDigest(db, studentId, false);
}

export function resubscribe(db: Db, studentId: string) {
  touch(db, studentId, { unsubscribedAt: null });
  const p = ensurePrefs(db, studentId);
  syncDigest(db, studentId, !p.kindsOff.includes("weekly_recap"));
}

/** Who holds this token: an email-settings token, or the older weekly-digest unsubscribe token. */
export function studentForToken(db: Db, token: string): string | null {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const a = db
    .select({ id: emailPreferences.studentId })
    .from(emailPreferences)
    .where(eq(emailPreferences.token, token))
    .get();
  if (a) return a.id;
  return (
    db.select({ id: digestSettings.studentId }).from(digestSettings).where(eq(digestSettings.token, token)).get()?.id ??
    null
  );
}

export type TokenChoice = "recap_only" | "pause_month" | "turn_off_news" | "unsubscribe_all" | "resubscribe";

/** What the no-sign-in page's buttons do. Returns false for an unknown token or choice. */
export function applyTokenChoice(db: Db, token: string, choice: string, now = new Date()): boolean {
  const studentId = studentForToken(db, token);
  if (!studentId) return false;
  switch (choice as TokenChoice) {
    case "recap_only":
      resubscribe(db, studentId);
      setGroups(db, studentId, ["recap"]);
      setCadence(db, studentId, "light", "user");
      return true;
    case "pause_month":
      pauseFor(db, studentId, 30, now);
      return true;
    case "turn_off_news":
      setGroups(
        db,
        studentId,
        getEmailView(db, studentId)
          .groups.filter((g) => g.on && g.group !== "news")
          .map((g) => g.group),
      );
      return true;
    case "unsubscribe_all":
      unsubscribeAll(db, studentId, now);
      return true;
    case "resubscribe":
      resubscribe(db, studentId);
      return true;
    default:
      return false;
  }
}

/** Students whose address complained are unsubscribed everywhere (see the Resend webhook), row made if missing. */
export function unsubscribeStudents(db: Db, studentIds: string[], now = new Date()) {
  for (const id of studentIds) unsubscribeAll(db, id, now);
}
