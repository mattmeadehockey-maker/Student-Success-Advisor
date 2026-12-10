/**
 * Warnings the student dismissed, saved to the account. No `server-only` import, so tests run it on an in-memory
 * database.
 */

import { and, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { dismissedWarnings } from "@/shared/db/schema";

export interface DismissedWarning {
  key: string;
  title: string;
  detail: string | null;
  href: string | null;
  dismissedAt: Date;
}

export interface DismissInput {
  key: string;
  title: string;
  detail?: string | null;
  href?: string | null;
}

/** Newest dismissal first. */
export function listDismissed(db: Db, studentId: string): DismissedWarning[] {
  return db
    .select({
      key: dismissedWarnings.key,
      title: dismissedWarnings.title,
      detail: dismissedWarnings.detail,
      href: dismissedWarnings.href,
      dismissedAt: dismissedWarnings.dismissedAt,
    })
    .from(dismissedWarnings)
    .where(and(eq(dismissedWarnings.studentId, studentId), isNull(dismissedWarnings.clearedAt)))
    .orderBy(desc(dismissedWarnings.dismissedAt), desc(dismissedWarnings.key))
    .all();
}

/** Saves a dismissal; dismissing the same warning again only refreshes its text. */
export function dismiss(db: Db, studentId: string, input: DismissInput, at = new Date()): void {
  const { key, title, detail = null, href = null } = input;
  db.insert(dismissedWarnings)
    .values({ studentId, key, title, detail, href, dismissedAt: at })
    .onConflictDoUpdate({
      target: [dismissedWarnings.studentId, dismissedWarnings.key],
      set: { title, detail, href },
    })
    .run();
}

/** Adds keys the account doesn't have yet (dismissals made before they were saved to the account). */
export function importKeys(db: Db, studentId: string, keys: readonly string[], at = new Date()): void {
  for (const key of keys) {
    db.insert(dismissedWarnings)
      .values({ studentId, key, title: "A warning you hid earlier", dismissedAt: at })
      .onConflictDoNothing()
      .run();
  }
}

export function restore(db: Db, studentId: string, key: string): void {
  db.delete(dismissedWarnings)
    .where(and(eq(dismissedWarnings.studentId, studentId), eq(dismissedWarnings.key, key)))
    .run();
}

/** The keys of every dismissed warning, listed or cleared: the pages hide all of them. */
export function hiddenKeys(db: Db, studentId: string): string[] {
  return db
    .select({ key: dismissedWarnings.key })
    .from(dismissedWarnings)
    .where(eq(dismissedWarnings.studentId, studentId))
    .all()
    .map((r) => r.key);
}

/** Takes one warning off the Settings list for good. It stays hidden where it came from. */
export function clearOne(db: Db, studentId: string, key: string, at = new Date()): void {
  db.update(dismissedWarnings)
    .set({ clearedAt: at })
    .where(and(eq(dismissedWarnings.studentId, studentId), eq(dismissedWarnings.key, key)))
    .run();
}

/** Takes every dismissed warning off the Settings list for good. */
export function clearAll(db: Db, studentId: string, at = new Date()): void {
  db.update(dismissedWarnings)
    .set({ clearedAt: at })
    .where(and(eq(dismissedWarnings.studentId, studentId), isNull(dismissedWarnings.clearedAt)))
    .run();
}

export function restoreAll(db: Db, studentId: string): void {
  db.delete(dismissedWarnings)
    .where(and(eq(dismissedWarnings.studentId, studentId), isNull(dismissedWarnings.clearedAt)))
    .run();
}
