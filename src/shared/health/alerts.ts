/**
 * Urgent emails to the site's admins: only when a tile has turned red, and at most once per problem per day, so an
 * outage can't fill an inbox. Anything amber waits on the Admin page. The send function is passed in, so tests don't
 * need a mail server. No Next imports.
 */

import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, siteSettings } from "@/shared/db/schema";
import type { EmailMessage, SendResult } from "@/shared/email/send";
import { adminAlertMessage } from "@/shared/email/templates";
import type { Tile } from "./status";

/** Problems worth waking someone for. (Email trouble is left out: the alert would be sent by the thing that is broken.) */
const URGENT: Tile["key"][] = ["backups", "disk", "errors"];

const key = (tile: string) => `alert_sent:${tile}`;
const day = (d: Date) => d.toISOString().slice(0, 10);

function lastSentDay(db: Db, tile: string): string | null {
  return (
    db
      .select({ v: siteSettings.value })
      .from(siteSettings)
      .where(eq(siteSettings.key, key(tile)))
      .get()?.v ?? null
  );
}

function markSent(db: Db, tile: string, today: string) {
  db.insert(siteSettings)
    .values({ key: key(tile), value: today })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: today, updatedAt: new Date() } })
    .run();
}

/** Emails of admins who can receive mail: confirmed and not turned off. */
export function adminEmails(db: Db): string[] {
  return db
    .select({ email: accounts.email })
    .from(accounts)
    .where(and(eq(accounts.isAdmin, true), isNull(accounts.disabledAt)))
    .all()
    .map((r) => r.email);
}

export async function sendUrgentAlerts(
  db: Db,
  tiles: Tile[],
  send: (msg: EmailMessage) => Promise<SendResult>,
  siteUrl: string,
  now: Date = new Date(),
): Promise<number> {
  const today = day(now);
  const due = tiles.filter((t) => t.level === "bad" && URGENT.includes(t.key) && lastSentDay(db, t.key) !== today);
  if (due.length === 0) return 0;
  const to = adminEmails(db);
  if (to.length === 0) return 0;

  let sent = 0;
  for (const address of to) {
    const r = await send(adminAlertMessage(address, due, siteUrl));
    if (r.ok) sent++;
  }
  // Only note it as sent when someone actually got it, so a failed send is tried again next check.
  if (sent > 0) for (const t of due) markSent(db, t.key, today);
  return sent;
}
