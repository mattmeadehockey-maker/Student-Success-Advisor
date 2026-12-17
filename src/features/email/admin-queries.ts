/** What the admin email console reads: the log, why emails were held back, and finding a student. No Next imports. */

import { desc, eq, gte, like, or, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, emailSends, students } from "@/shared/db/schema";

const DAY = 24 * 60 * 60_000;

export interface LogRow {
  id: string;
  who: string;
  studentId: string;
  kind: string;
  status: string;
  skipReason: string | null;
  subject: string | null;
  facts: string[] | null;
  at: Date;
  clickedAt: Date | null;
  returnedAt: Date | null;
}

/** Latest log lines, newest first, for everyone or one student. */
export function recentLog(db: Db, opts: { studentId?: string; limit?: number } = {}): LogRow[] {
  return db
    .select({
      id: emailSends.id,
      who: accounts.username,
      studentId: emailSends.studentId,
      kind: emailSends.kind,
      status: emailSends.status,
      skipReason: emailSends.skipReason,
      subject: emailSends.subject,
      facts: emailSends.facts,
      at: emailSends.createdAt,
      clickedAt: emailSends.clickedAt,
      returnedAt: emailSends.returnedAt,
    })
    .from(emailSends)
    .innerJoin(accounts, eq(accounts.studentId, emailSends.studentId))
    .where(opts.studentId ? eq(emailSends.studentId, opts.studentId) : undefined)
    .orderBy(desc(emailSends.createdAt))
    .limit(opts.limit ?? 50)
    .all();
}

/** How many emails of each status in the last `days` days, and why the skipped ones were held back. */
export function outcomeCounts(db: Db, days: number, now: Date = new Date()) {
  const since = new Date(now.getTime() - days * DAY);
  const rows = db
    .select({ status: emailSends.status, reason: emailSends.skipReason, n: sql<number>`count(*)` })
    .from(emailSends)
    .where(gte(emailSends.createdAt, since))
    .groupBy(emailSends.status, emailSends.skipReason)
    .all();
  const byStatus: Record<string, number> = {};
  const reasons: { reason: string; n: number }[] = [];
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + r.n;
    if (r.status === "skipped" && r.reason) reasons.push({ reason: r.reason, n: r.n });
  }
  return { byStatus, reasons: reasons.sort((a, b) => b.n - a.n) };
}

/** Up to 5 students whose username, email or name contains the text. */
export function findStudents(db: Db, q: string) {
  const text = q.trim().replace(/[%_]/g, "");
  if (text.length < 4) return [];
  const needle = `%${text}%`;
  return db
    .select({
      studentId: sql<string>`${accounts.studentId}`,
      username: accounts.username,
      email: accounts.email,
      name: students.name,
    })
    .from(accounts)
    .innerJoin(students, eq(students.id, accounts.studentId))
    .where(or(like(accounts.username, needle), like(accounts.email, needle), like(students.name, needle)))
    .limit(5)
    .all();
}

/** Students whose stage matches (for bulk tagging). */
export function studentIdsInStage(db: Db, stage: string): string[] {
  return db
    .all<{ student_id: string }>(sql`select student_id from student_segments where stage = ${stage}`)
    .map((r) => r.student_id);
}
