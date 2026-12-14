/**
 * Saved notifications. No `server-only` import, so tests run it on an in-memory database.
 */

import { and, desc, eq, isNotNull, isNull, like, lt, not, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { notifications } from "@/shared/db/schema";
import type { DueNotification, NotificationKind } from "./due";

export interface SavedNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string | null;
  createdAt: Date;
  read: boolean;
}

/** Things that happened once (a score posted) rather than things that are true now; they fade after this long. */
export const EVENT_KEY_PREFIX = "score:";
/** A school notice (you were added to or removed from a school) is an event too. */
export const SCHOOL_KEY_PREFIX = "school:";
export const EVENT_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

/** Saves a notification about something that happened. Unlike the others it is not resolved when the next pass doesn't list it. */
export function saveEventNotification(db: Db, studentId: string, n: DueNotification, at = new Date()): boolean {
  const out = db
    .insert(notifications)
    .values({ studentId, key: n.key, kind: n.kind, title: n.title, body: n.body, href: n.href, createdAt: at })
    .onConflictDoNothing()
    .run();
  return out.changes > 0;
}

/**
 * Brings the saved notifications in line with what is true now: new ones are added, ones that are still true stay as
 * they are, ones that stopped being true are marked resolved, and one that became true again comes back unread.
 * Returns the ones that are new to the student (never shown, or back after being resolved), for push alerts.
 */
export function syncNotifications(
  db: Db,
  studentId: string,
  due: readonly DueNotification[],
  at = new Date(),
): DueNotification[] {
  const fresh: DueNotification[] = [];
  db.transaction((tx) => {
    for (const n of due) {
      const had = tx
        .select({ resolvedAt: notifications.resolvedAt, deletedAt: notifications.deletedAt })
        .from(notifications)
        .where(and(eq(notifications.studentId, studentId), eq(notifications.key, n.key)))
        .get();
      if (had?.deletedAt) continue; // deleted for good: neither listed nor raised again
      if (!had || had.resolvedAt !== null) fresh.push(n);
      tx.insert(notifications)
        .values({ studentId, key: n.key, kind: n.kind, title: n.title, body: n.body, href: n.href, createdAt: at })
        .onConflictDoUpdate({
          target: [notifications.studentId, notifications.key],
          set: {
            title: n.title,
            body: n.body,
            href: n.href,
            // Back again after being resolved: show it as new.
            readAt: sql`case when ${notifications.resolvedAt} is not null then null else ${notifications.readAt} end`,
            createdAt: sql`case when ${notifications.resolvedAt} is not null then ${at.getTime()} else ${notifications.createdAt} end`,
            resolvedAt: null,
          },
        })
        .run();
    }
    const keys = due.map((n) => n.key);
    tx.update(notifications)
      .set({ resolvedAt: at })
      .where(
        and(
          eq(notifications.studentId, studentId),
          isNull(notifications.resolvedAt),
          keys.length > 0 ? notInArray(notifications.key, keys) : undefined,
          // Events stay until they are old, whatever the current pass lists.
          not(like(notifications.key, `${EVENT_KEY_PREFIX}%`)),
          not(like(notifications.key, `${SCHOOL_KEY_PREFIX}%`)),
        ),
      )
      .run();
    tx.update(notifications)
      .set({ resolvedAt: at })
      .where(
        and(
          eq(notifications.studentId, studentId),
          isNull(notifications.resolvedAt),
          or(like(notifications.key, `${EVENT_KEY_PREFIX}%`), like(notifications.key, `${SCHOOL_KEY_PREFIX}%`)),
          lt(notifications.createdAt, new Date(at.getTime() - EVENT_LIFETIME_MS)),
        ),
      )
      .run();
  });
  return fresh;
}

/** The notifications that are still true, newest first. */
export function listNotifications(db: Db, studentId: string): SavedNotification[] {
  return db
    .select()
    .from(notifications)
    .where(
      and(eq(notifications.studentId, studentId), isNull(notifications.resolvedAt), isNull(notifications.deletedAt)),
    )
    .orderBy(desc(notifications.createdAt), desc(notifications.key))
    .all()
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      href: r.href,
      createdAt: r.createdAt,
      read: r.readAt !== null,
    }));
}

export function markRead(db: Db, studentId: string, id: string, at = new Date()): void {
  db.update(notifications)
    .set({ readAt: at })
    .where(and(eq(notifications.studentId, studentId), eq(notifications.id, id), isNull(notifications.readAt)))
    .run();
}

/** Deletes one notification for good: it stays out of the list and is never raised again. */
export function deleteNotification(db: Db, studentId: string, id: string, at = new Date()): void {
  db.update(notifications)
    .set({ deletedAt: at, readAt: at })
    .where(and(eq(notifications.studentId, studentId), eq(notifications.id, id), isNull(notifications.deletedAt)))
    .run();
}

/** Deletes every notification you have already read, for good. */
export function deleteAllRead(db: Db, studentId: string, at = new Date()): void {
  db.update(notifications)
    .set({ deletedAt: at })
    .where(
      and(eq(notifications.studentId, studentId), isNotNull(notifications.readAt), isNull(notifications.deletedAt)),
    )
    .run();
}

export function markAllRead(db: Db, studentId: string, at = new Date()): void {
  db.update(notifications)
    .set({ readAt: at })
    .where(and(eq(notifications.studentId, studentId), isNull(notifications.readAt), isNull(notifications.resolvedAt)))
    .run();
}
