/**
 * Phone push alerts, opt-in. A device that agreed is a row in push_subscriptions; when a new notification of a kind
 * it asked for is saved (a score posted, a big deadline, Canvas trouble) the same title and text are sent to it. The
 * sender is passed in so tests use a fake endpoint; the real one (push-send.ts) signs with the site's VAPID keys. No
 * Next imports, so tests run it on an in-memory database.
 */

import { and, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { pushSubscriptions } from "@/shared/db/schema";
import { EVENT_KEY_PREFIX } from "./store";
import type { DueNotification, NotificationKind } from "./due";

/** The kinds that can be pushed, and what a device gets by default. Transcript reminders are never pushed. */
export const PUSH_KINDS = ["grade", "deadline", "canvas"] as const satisfies readonly NotificationKind[];
export type PushKind = (typeof PUSH_KINDS)[number];
const MAX_PER_PASS = 3;

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Where tapping it goes (an app path). */
  url: string;
  /** Same tag replaces an older alert instead of stacking. */
  tag: string;
}

/** Sends one message. Returns false when the push service says the subscription is gone (404 or 410). */
export type PushSender = (sub: PushSubscriptionInput, message: PushMessage) => Promise<boolean>;

export const parseKinds = (csv: string): PushKind[] => PUSH_KINDS.filter((k) => csv.split(",").includes(k));

/** Whether this notification should be pushed to a device that asked for these kinds. */
export function pushable(n: DueNotification, kinds: readonly PushKind[]): boolean {
  if (!(PUSH_KINDS as readonly string[]).includes(n.kind)) return false;
  if (!kinds.includes(n.kind as PushKind)) return false;
  // "Grades" also covers dropping under a goal; only a posted score is worth a buzz.
  if (n.kind === "grade") return n.key.startsWith(EVENT_KEY_PREFIX);
  return true;
}

/** Remembers a device, or moves it to this student if the browser gave the same endpoint again. */
export function saveSubscription(db: Db, studentId: string, sub: PushSubscriptionInput, kinds: readonly PushKind[]) {
  const csv = kinds.join(",");
  db.insert(pushSubscriptions)
    .values({ studentId, ...sub, kinds: csv })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { studentId, p256dh: sub.p256dh, auth: sub.auth, kinds: csv },
    })
    .run();
}

export function removeSubscription(db: Db, studentId: string, endpoint: string): void {
  db.delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.studentId, studentId), eq(pushSubscriptions.endpoint, endpoint)))
    .run();
}

export function setSubscriptionKinds(db: Db, studentId: string, endpoint: string, kinds: readonly PushKind[]): void {
  db.update(pushSubscriptions)
    .set({ kinds: kinds.join(",") })
    .where(and(eq(pushSubscriptions.studentId, studentId), eq(pushSubscriptions.endpoint, endpoint)))
    .run();
}

export function listSubscriptions(db: Db, studentId: string) {
  return db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.studentId, studentId))
    .all()
    .map((r) => ({ endpoint: r.endpoint, kinds: parseKinds(r.kinds) }));
}

/**
 * Pushes new notifications to the student's devices (at most a few per pass), dropping subscriptions the push
 * service no longer knows. Never throws: an alert that fails to send must not break the page or the sync.
 */
export async function pushNew(
  db: Db,
  studentId: string,
  fresh: readonly DueNotification[],
  send: PushSender,
): Promise<number> {
  if (fresh.length === 0) return 0;
  const subs = db.select().from(pushSubscriptions).where(eq(pushSubscriptions.studentId, studentId)).all();
  let sent = 0;
  for (const sub of subs) {
    const kinds = parseKinds(sub.kinds);
    for (const n of fresh.filter((x) => pushable(x, kinds)).slice(0, MAX_PER_PASS)) {
      try {
        const ok = await send(
          { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          { title: n.title, body: n.body ?? "", url: n.href, tag: n.key },
        );
        if (!ok) {
          removeSubscription(db, studentId, sub.endpoint);
          break;
        }
        sent++;
      } catch {
        break; // a failing device doesn't stop the others
      }
    }
  }
  return sent;
}
