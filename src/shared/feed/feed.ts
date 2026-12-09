/**
 * The private calendar feed: a secret link a student pastes into Google or Apple Calendar. Only a hash of the link's
 * token is stored (a leaked database can't be used to read anyone's calendar), a student has one live link at a time,
 * and revoking it stops the feed at once. No Next imports, so tests use an in-memory database.
 */

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { assignments, calendarFeeds, courses, keyDates, personalEvents } from "@/shared/db/schema";
import { buildIcs, type FeedEvent } from "./ics";

const DAY = 24 * 60 * 60_000;
/** How long a due date stays in the feed after it has passed. */
const LOOKBACK_DAYS = 14;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Makes a new link (ending any earlier one) and returns its token. The token is not stored, so it is only shown once. */
export function createFeed(db: Db, studentId: string, now: Date = new Date()): string {
  const token = randomBytes(32).toString("base64url");
  db.transaction((tx) => {
    tx.update(calendarFeeds)
      .set({ revokedAt: now })
      .where(and(eq(calendarFeeds.studentId, studentId), isNull(calendarFeeds.revokedAt)))
      .run();
    tx.insert(calendarFeeds)
      .values({ studentId, tokenHash: hashToken(token) })
      .run();
  });
  return token;
}

export function revokeFeed(db: Db, studentId: string, now: Date = new Date()): void {
  db.update(calendarFeeds)
    .set({ revokedAt: now })
    .where(and(eq(calendarFeeds.studentId, studentId), isNull(calendarFeeds.revokedAt)))
    .run();
}

export function hasLiveFeed(db: Db, studentId: string): boolean {
  return Boolean(
    db
      .select({ id: calendarFeeds.id })
      .from(calendarFeeds)
      .where(and(eq(calendarFeeds.studentId, studentId), isNull(calendarFeeds.revokedAt)))
      .get(),
  );
}

/** The student a live token belongs to, or null (wrong shape, unknown, or revoked). The hashes are compared in constant time. */
export function studentForToken(db: Db, token: string): { studentId: string; hash: string } | null {
  if (!TOKEN.test(token)) return null;
  const hash = hashToken(token);
  const row = db
    .select({ studentId: calendarFeeds.studentId, hash: calendarFeeds.tokenHash })
    .from(calendarFeeds)
    .where(and(eq(calendarFeeds.tokenHash, hash), isNull(calendarFeeds.revokedAt)))
    .get();
  if (!row || !timingSafeEqual(Buffer.from(row.hash), Buffer.from(hash))) return null;
  return { studentId: row.studentId, hash };
}

const isExam = (title: string) => /\b(exam|midterm|final)\b/i.test(title);

/** Every due date, key date and personal event for one student. Only that student's rows are read. */
export function feedEvents(db: Db, studentId: string, now: Date = new Date()): FeedEvent[] {
  const mine = db.select().from(courses).where(eq(courses.studentId, studentId)).all();
  const label = new Map(mine.map((c) => [c.id, c.displayName?.trim() || c.code]));
  const ids = mine.map((c) => c.id);
  const events: FeedEvent[] = [];
  const since = now.getTime() - LOOKBACK_DAYS * DAY;

  for (const a of ids.length ? db.select().from(assignments).where(inArray(assignments.courseId, ids)).all() : []) {
    if (!a.dueAt || a.status === "excused" || a.dueAt.getTime() < since) continue;
    events.push({
      uid: `a-${a.id}@studentsuccessadvisor.com`,
      kind: "timed",
      start: a.dueAt,
      minutes: 30,
      summary: `${label.get(a.courseId)}: ${a.title}`,
      description: ["Due", a.pointsPossible > 0 ? `${a.pointsPossible} points` : null, isExam(a.title) ? "Exam" : null]
        .filter(Boolean)
        .join(", "),
    });
  }
  for (const k of ids.length ? db.select().from(keyDates).where(inArray(keyDates.courseId, ids)).all() : []) {
    events.push({
      uid: `k-${k.id}@studentsuccessadvisor.com`,
      kind: "allday",
      ymd: k.date,
      summary: `${label.get(k.courseId)}: ${k.title}`,
    });
  }
  for (const p of db.select().from(personalEvents).where(eq(personalEvents.studentId, studentId)).all()) {
    events.push({ uid: `p-${p.id}@studentsuccessadvisor.com`, kind: "allday", ymd: p.date, summary: p.title });
  }
  return events;
}

/** The whole .ics text for a live token, or null. */
export function feedForToken(db: Db, token: string, now: Date = new Date()): string | null {
  const found = studentForToken(db, token);
  return found ? buildIcs(feedEvents(db, found.studentId, now), now) : null;
}
