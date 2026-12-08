/**
 * Saved notifications. No `server-only` import, so tests run it on an in-memory database.
 */

import { and, desc, eq, isNull, notInArray, sql } from "drizzle-orm";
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

/**
 * Brings the saved notifications in line with what is true now: new ones are added, ones that are still true stay as
 * they are, ones that stopped being true are marked resolved, and one that became true again comes back unread.
 */
export function syncNotifications(db: Db, studentId: string, due: readonly DueNotification[], at = new Date()): void {
  db.transaction((tx) => {
    for (const n of due) {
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
        ),
      )
      .run();
  });
}

/** The notifications that are still true, newest first. */
export function listNotifications(db: Db, studentId: string): SavedNotification[] {
  return db
    .select()
    .from(notifications)
    .where(and(eq(notifications.studentId, studentId), isNull(notifications.resolvedAt)))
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

export function markAllRead(db: Db, studentId: string, at = new Date()): void {
  db.update(notifications)
    .set({ readAt: at })
    .where(and(eq(notifications.studentId, studentId), isNull(notifications.readAt), isNull(notifications.resolvedAt)))
    .run();
}
