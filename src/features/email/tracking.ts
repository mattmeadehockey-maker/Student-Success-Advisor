/**
 * What happened after an email went out: a click (the link goes through /e/<send id>), a return visit (a session
 * used within three days after the send), and the numbers by kind. Also the automatic step down for students who
 * keep ignoring us. A scanner that prefetches links can register a click that was not a person; the return visit is
 * the number to trust. No Next imports.
 */

import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { emailPreferences, emailSends } from "@/shared/db/schema";
import { appLink, type EmailConfig } from "@/shared/email/config";
import { kindDef, type Cadence } from "./kinds";

const DAY = 24 * 60 * 60_000;

/** `/path?x=y` for a link inside an email, going through the click recorder. */
export function trackedLink(
  cfg: EmailConfig,
  sendId: string,
  path: string,
  query: Record<string, string> = {},
): string {
  const target = new URL(appLink(cfg, path, query));
  return appLink(cfg, `/e/${sendId}`, { to: `${target.pathname}${target.search}` });
}

/** Only a path on this site: starts with one slash, no scheme, no backslash tricks. Anything else becomes the home page. */
export function safeTarget(to: string | null): string {
  if (!to || !to.startsWith("/") || to.startsWith("//") || to.includes("\\") || /[\u0000-\u001f]/.test(to)) return "/";
  return to;
}

/** Marks the first click. Returns false when the id is not a send. */
export function recordClick(db: Db, sendId: string, now: Date = new Date()): boolean {
  const row = db.select({ id: emailSends.id }).from(emailSends).where(eq(emailSends.id, sendId)).get();
  if (!row) return false;
  db.update(emailSends)
    .set({ clickedAt: now })
    .where(and(eq(emailSends.id, sendId), isNull(emailSends.clickedAt)))
    .run();
  return true;
}

/** A send counts as returned when the student used the site within three days after it, and it is stamped once. */
export function attributeReturns(db: Db, now: Date = new Date()): void {
  const since = now.getTime() - 3 * DAY;
  db.run(sql`
    update email_sends set returned_at = (
      select max(s.last_used_at) from sessions s join accounts a on a.id = s.account_id
      where a.student_id = email_sends.student_id and s.last_used_at > email_sends.sent_at
        and s.last_used_at <= email_sends.sent_at + ${3 * DAY}
    )
    where status = 'sent' and returned_at is null and sent_at >= ${since}
      and exists (
        select 1 from sessions s join accounts a on a.id = s.account_id
        where a.student_id = email_sends.student_id and s.last_used_at > email_sends.sent_at
          and s.last_used_at <= email_sends.sent_at + ${3 * DAY}
      )`);
}

export interface KindMetrics {
  kind: string;
  sent: number;
  clicked: number;
  returned: number;
  clickRate: number;
  returnRate: number;
}

/** Sent, clicked and returned per kind over the last `days` days (only real sends, never dry runs). */
export function emailMetrics(db: Db, days: number, now: Date = new Date()): KindMetrics[] {
  const since = new Date(now.getTime() - days * DAY);
  const rows = db
    .select({
      kind: emailSends.kind,
      sent: sql<number>`count(*)`,
      clicked: sql<number>`count(${emailSends.clickedAt})`,
      returned: sql<number>`count(${emailSends.returnedAt})`,
    })
    .from(emailSends)
    .where(and(eq(emailSends.status, "sent"), gte(emailSends.sentAt, since)))
    .groupBy(emailSends.kind)
    .all();
  return rows
    .map((r) => ({
      ...r,
      clickRate: r.sent ? r.clicked / r.sent : 0,
      returnRate: r.sent ? r.returned / r.sent : 0,
    }))
    .sort((a, b) => b.sent - a.sent);
}

const STEP_DOWN: Record<string, Cadence | null> = { normal: "light", light: "minimal", minimal: null, off: null };

/**
 * Three emails in a row with no click and no return, each at least three days old and all sent since the cadence
 * last changed: drop one level. Only for students who never picked a cadence themselves (nor did an admin).
 */
export function backOffIfIgnored(db: Db, studentId: string, now: Date = new Date()): boolean {
  const prefs = db.select().from(emailPreferences).where(eq(emailPreferences.studentId, studentId)).get();
  if (!prefs || (prefs.cadenceSource !== "default" && prefs.cadenceSource !== "auto")) return false;
  const next = STEP_DOWN[prefs.cadence];
  if (!next) return false;
  const last = db
    .select()
    .from(emailSends)
    .where(and(eq(emailSends.studentId, studentId), eq(emailSends.status, "sent")))
    .orderBy(desc(emailSends.sentAt))
    .limit(12)
    .all()
    .filter((r) => kindDef(r.kind)?.class !== "service" && !r.campaignId)
    .slice(0, 3);
  if (last.length < 3) return false;
  for (const r of last) {
    if (!r.sentAt || r.sentAt <= prefs.updatedAt || now.getTime() - r.sentAt.getTime() < 3 * DAY) return false;
    if (r.clickedAt || r.returnedAt) return false;
  }
  db.update(emailPreferences)
    .set({ cadence: next, cadenceSource: "auto", updatedAt: now })
    .where(eq(emailPreferences.studentId, studentId))
    .run();
  return true;
}
