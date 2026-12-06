/**
 * What the Admin page reads and changes. This is the one place that reads across accounts on purpose (every
 * other query is scoped to the signed-in student); it never returns password hashes or saved keys.
 * No cookies or Next imports, so tests run it on an in-memory database.
 */

import { and, count, desc, eq, gte, isNotNull, max, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, adminEvents, courses, sessions } from "@/shared/db/schema";
import { deleteSessionsFor, findAccountByUsername } from "./accounts";

export interface AdminUserRow {
  id: string;
  studentId: string;
  username: string;
  email: string;
  verified: boolean;
  isAdmin: boolean;
  disabled: boolean;
  createdAt: Date;
  lastActive: Date | null;
  courseCount: number;
}

export function listUsers(db: Db, search = ""): AdminUserRow[] {
  const lastActive = db
    .select({ accountId: sessions.accountId, at: max(sessions.lastUsedAt).as("at") })
    .from(sessions)
    .groupBy(sessions.accountId)
    .as("last_active");
  const courseCounts = db
    .select({ studentId: courses.studentId, n: count().as("n") })
    .from(courses)
    .groupBy(courses.studentId)
    .as("course_counts");
  const q = search.trim().toLowerCase();
  const rows = db
    .select({
      id: accounts.id,
      studentId: accounts.studentId,
      username: accounts.username,
      email: accounts.email,
      emailVerifiedAt: accounts.emailVerifiedAt,
      isAdmin: accounts.isAdmin,
      disabledAt: accounts.disabledAt,
      createdAt: accounts.createdAt,
      lastActive: lastActive.at,
      courseCount: courseCounts.n,
    })
    .from(accounts)
    .leftJoin(lastActive, eq(lastActive.accountId, accounts.id))
    .leftJoin(courseCounts, eq(courseCounts.studentId, accounts.studentId))
    .where(
      q ? sql`(instr(lower(${accounts.username}), ${q}) > 0 OR instr(lower(${accounts.email}), ${q}) > 0)` : undefined,
    )
    .orderBy(desc(accounts.createdAt))
    .all();
  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    username: r.username,
    email: r.email,
    verified: r.emailVerifiedAt !== null,
    isAdmin: r.isAdmin,
    disabled: r.disabledAt !== null,
    createdAt: r.createdAt,
    // A subquery's max() comes back as the raw number.
    lastActive: r.lastActive == null ? null : new Date(Number(r.lastActive)),
    courseCount: Number(r.courseCount ?? 0),
  }));
}

export interface SiteCounts {
  accounts: number;
  verified: number;
  signupsLast7Days: number;
  activeLast7Days: number;
}

export function siteCounts(db: Db, now: Date = new Date()): SiteCounts {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const n = (rows: { n: number }[]) => Number(rows[0]?.n ?? 0);
  return {
    accounts: n(db.select({ n: count() }).from(accounts).all()),
    verified: n(db.select({ n: count() }).from(accounts).where(isNotNull(accounts.emailVerifiedAt)).all()),
    signupsLast7Days: n(db.select({ n: count() }).from(accounts).where(gte(accounts.createdAt, weekAgo)).all()),
    activeLast7Days: n(
      db
        .select({ n: sql<number>`count(distinct ${sessions.accountId})` })
        .from(sessions)
        .where(gte(sessions.lastUsedAt, weekAgo))
        .all(),
    ),
  };
}

/** Turns an account off (its sessions end now) or back on. */
export function setDisabled(db: Db, accountId: string, disabled: boolean, now: Date = new Date()): void {
  db.transaction((tx) => {
    tx.update(accounts)
      .set({ disabledAt: disabled ? now : null })
      .where(eq(accounts.id, accountId))
      .run();
    if (disabled) deleteSessionsFor(tx, accountId);
  });
}

export function setAdmin(db: Db, accountId: string, isAdmin: boolean): void {
  db.update(accounts).set({ isAdmin }).where(eq(accounts.id, accountId)).run();
}

export function adminCount(db: Db): number {
  return Number(
    db
      .select({ n: count() })
      .from(accounts)
      .where(and(eq(accounts.isAdmin, true), sql`${accounts.disabledAt} IS NULL`))
      .get()?.n ?? 0,
  );
}

/** For the command line: make a username an admin (or not). Returns false when there's no such account. */
export function grantAdminByUsername(db: Db, username: string, isAdmin: boolean): boolean {
  const account = findAccountByUsername(db, username);
  if (!account) return false;
  setAdmin(db, account.id, isAdmin);
  return true;
}

export function logAdminEvent(
  db: Db,
  input: { actorAccountId: string | null; actorName: string; action: string; target?: string | null },
): void {
  db.insert(adminEvents)
    .values({
      actorAccountId: input.actorAccountId,
      actorName: input.actorName,
      action: input.action,
      target: input.target ?? null,
    })
    .run();
}

export function listAdminEvents(db: Db, limit = 50) {
  return db.select().from(adminEvents).orderBy(desc(adminEvents.createdAt)).limit(limit).all();
}
