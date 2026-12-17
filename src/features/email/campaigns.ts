/**
 * Broadcasts: a one-off announcement to a chosen audience. The audience is worked out on the spot (stages and tags),
 * people who opted out are never included, and every recipient gets a log row keyed to the campaign so a retry can
 * never double-send. No Next imports.
 */

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, emailCampaigns, studentSegments, students } from "@/shared/db/schema";
import type { EmailConfig } from "@/shared/email/config";
import type { EmailMessage, SendResult } from "@/shared/email/send";
import { renderAnnouncement } from "./emails";
import { emailSettingsLink, listUnsubscribeHeaders } from "./unsubscribe-headers";
import { getEngineMode } from "./settings";
import { ensurePrefs, insertSend, isSuppressed, markFailed, setResendId } from "./store";
import { tagsByStudent } from "./tags";
import { trackedLink } from "./tracking";

export type Campaign = typeof emailCampaigns.$inferSelect;
export type Audience = Campaign["audience"];
export interface Recipient {
  studentId: string;
  email: string;
  firstName: string;
  token: string;
}

export const MAX_RECIPIENTS = 1000;

const clean = (xs: string[]) => [...new Set(xs.map((x) => x.trim().toLowerCase()).filter(Boolean))];

export function parseAudience(stages: string[], tags: string, excludeTags: string): Audience {
  const split = (s: string) => clean(s.split(/[,\s]+/));
  return { stages: clean(stages), tags: split(tags), excludeTags: split(excludeTags) };
}

/** Who would get this campaign now: verified, enabled, in the audience, and still opted in to product news. */
export function resolveAudience(db: Db, a: Audience, mode = getEngineMode(db), now: Date = new Date()): Recipient[] {
  const people = db
    .select({
      studentId: students.id,
      firstName: students.firstName,
      name: students.name,
      email: accounts.email,
      isOwner: accounts.isOwner,
      stage: studentSegments.stage,
    })
    .from(accounts)
    .innerJoin(students, eq(students.id, accounts.studentId))
    .leftJoin(studentSegments, eq(studentSegments.studentId, students.id))
    .where(and(isNotNull(accounts.emailVerifiedAt), isNull(accounts.disabledAt)))
    .all();
  const tags = tagsByStudent(db);
  const out: Recipient[] = [];
  for (const p of people) {
    if (mode === "admins_only" && !p.isOwner) continue;
    const mine = tags.get(p.studentId) ?? [];
    if (a.stages.length && !a.stages.includes(p.stage ?? "new")) continue;
    if (a.tags.length && !a.tags.some((t) => mine.includes(t))) continue;
    if (a.excludeTags.some((t) => mine.includes(t))) continue;
    const prefs = ensurePrefs(db, p.studentId);
    if (prefs.unsubscribedAt || prefs.cadence === "off" || prefs.kindsOff.includes("announcement")) continue;
    if (prefs.pausedUntil && prefs.pausedUntil > now) continue;
    if (isSuppressed(db, p.email)) continue;
    out.push({
      studentId: p.studentId,
      email: p.email,
      firstName: p.firstName?.trim() || p.name.split(" ")[0] || "there",
      token: prefs.token,
    });
  }
  return out;
}

type Sender = (m: EmailMessage) => Promise<SendResult>;

function build(c: Campaign, cfg: EmailConfig, r: Recipient, sendId: string | null) {
  const link = (path: string) => (sendId ? trackedLink(cfg, sendId, path) : new URL(path, `${cfg.appUrl}/`).toString());
  return renderAnnouncement(
    {
      to: r.email,
      firstName: r.firstName,
      cfg,
      token: r.token,
      settingsLink: emailSettingsLink(cfg, r.token),
      link: (path) => link(path),
    },
    { subject: c.subject, preheader: c.preheader, body: c.body, ctaLabel: c.ctaLabel, ctaPath: c.ctaPath },
  );
}

/** One copy to the admin's own address to check how it looks. Not logged against any student. */
export async function sendTest(c: Campaign, cfg: EmailConfig, to: string, send: Sender): Promise<SendResult> {
  const built = build(c, cfg, { studentId: "", email: to, firstName: "there", token: "test" }, null);
  return send({ to, subject: `[Test] ${built.subject}`, html: built.html, text: built.text });
}

export interface CampaignRun {
  sent: number;
  failed: number;
  dryRun: number;
}

/** Sends to everyone resolved now. Refuses unless the engine is on, and only runs once per campaign. */
export async function sendCampaign(
  db: Db,
  c: Campaign,
  cfg: EmailConfig,
  send: Sender,
  now: Date = new Date(),
): Promise<CampaignRun | { error: string }> {
  const mode = getEngineMode(db);
  if (mode === "off") return { error: "The email engine is off. Turn it to dry run, admins only or live first." };
  const claimed = db
    .update(emailCampaigns)
    .set({ status: "sending" })
    .where(and(eq(emailCampaigns.id, c.id), eq(emailCampaigns.status, "draft")))
    .run();
  if (claimed.changes === 0) return { error: "This campaign was already sent." };
  const recipients = resolveAudience(db, c.audience, mode, now).slice(0, MAX_RECIPIENTS);
  const run: CampaignRun = { sent: 0, failed: 0, dryRun: 0 };
  for (const r of recipients) {
    const sendId = crypto.randomUUID();
    const built = build(c, cfg, r, sendId);
    const dedupeKey = `campaign:${c.id}:${r.studentId}`;
    const wrote = insertSend(db, {
      id: sendId,
      studentId: r.studentId,
      kind: "announcement",
      dedupeKey,
      status: mode === "dry_run" ? "dry_run" : "sent",
      subject: built.subject,
      facts: [c.name],
      campaignId: c.id,
      at: now,
    });
    if (!wrote) continue;
    if (mode === "dry_run") {
      run.dryRun += 1;
      continue;
    }
    const res = await send({
      to: r.email,
      subject: built.subject,
      html: built.html,
      text: built.text,
      headers: listUnsubscribeHeaders(cfg, r.token),
      ...(cfg.replyTo ? { replyTo: cfg.replyTo } : {}),
    });
    if (res.ok) {
      run.sent += 1;
      if (res.id) setResendId(db, dedupeKey, res.id);
    } else {
      run.failed += 1;
      markFailed(db, dedupeKey, now);
    }
  }
  db.update(emailCampaigns)
    .set({ status: "sent", sentAt: now, recipientCount: run.sent + run.dryRun })
    .where(eq(emailCampaigns.id, c.id))
    .run();
  return run;
}
