/**
 * The weekly digest's settings and the job that sends it. Takes the database and a send function, so tests run it
 * on an in-memory database with a recording transport. No Next imports (it runs from the server's timer).
 */

import { randomBytes } from "node:crypto";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, courses, digestSettings, students } from "@/shared/db/schema";
import { summarizeCourse, type CourseBundle } from "@/shared/db/mappers";
import { withDefaultScale } from "@/shared/data/gpa-store";
import { withCourseLabel } from "@/shared/lib/course-name";
import { appLink, type EmailConfig } from "@/shared/email/config";
import { digestMessage } from "@/shared/email/templates";
import type { EmailMessage, SendResult } from "@/shared/email/send";
import { listUnsubscribeHeaders } from "@/features/email/unsubscribe-headers";
import { buildDigest, isDigestHour, snapshotOf, type DigestCourse } from "./digest";

const DAY = 24 * 60 * 60_000;

export function isDigestOn(db: Db, studentId: string): boolean {
  return (
    db.select({ on: digestSettings.enabled }).from(digestSettings).where(eq(digestSettings.studentId, studentId)).get()
      ?.on ?? false
  );
}

/** Turns the digest on or off. Turning it on makes the row (and its unsubscribe token) the first time. */
export function setDigest(db: Db, studentId: string, enabled: boolean): void {
  db.insert(digestSettings)
    .values({ studentId, enabled, token: randomBytes(24).toString("hex") })
    .onConflictDoUpdate({ target: digestSettings.studentId, set: { enabled, updatedAt: new Date() } })
    .run();
}

/** Unsubscribes whoever holds this token. Returns that student's id, or null when the token matched nothing. */
export function unsubscribeStudent(db: Db, token: string): string | null {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const row = db
    .update(digestSettings)
    .set({ enabled: false, updatedAt: new Date() })
    .where(eq(digestSettings.token, token))
    .returning({ studentId: digestSettings.studentId })
    .get();
  return row?.studentId ?? null;
}

/** Unsubscribes whoever holds this token. True if it matched a row. */
export function unsubscribeByToken(db: Db, token: string): boolean {
  return unsubscribeStudent(db, token) !== null;
}

function loadCourses(db: Db, studentId: string, now: Date): DigestCourse[] {
  const rows = db.query.courses.findMany({
    where: eq(courses.studentId, studentId),
    with: { categories: true, scale: true, assignments: true, gradeRules: true },
  });
  const bundles = withDefaultScale(db, studentId, rows.sync().map(withCourseLabel)) as CourseBundle[];
  return bundles.map((b) => {
    const s = summarizeCourse(b, now);
    return { id: b.id, code: s.code, percent: s.current.percent, letter: s.current.letter, assignments: b.assignments };
  });
}

export interface DigestRun {
  sent: number;
  skipped: number;
  failed: number;
}

/**
 * Sends the digest to every opted-in student whose local time is Sunday evening and who has not had one in the last
 * six days. Never sends to an unconfirmed or disabled account, or when there is nothing to say. `last_sent_at` is
 * written before the send finishes being reported, so a restart or a second tick in the same hour cannot repeat it.
 */
export async function sendDueDigests(
  db: Db,
  send: (msg: EmailMessage) => Promise<SendResult>,
  cfg: EmailConfig,
  now: Date = new Date(),
): Promise<DigestRun> {
  const run: DigestRun = { sent: 0, skipped: 0, failed: 0 };
  const rows = db
    .select({
      studentId: digestSettings.studentId,
      token: digestSettings.token,
      lastSentAt: digestSettings.lastSentAt,
      snapshot: digestSettings.snapshot,
      email: accounts.email,
      username: accounts.username,
      timeZone: students.timezone,
    })
    .from(digestSettings)
    .innerJoin(accounts, eq(accounts.studentId, digestSettings.studentId))
    .innerJoin(students, eq(students.id, digestSettings.studentId))
    .where(and(eq(digestSettings.enabled, true), isNotNull(accounts.emailVerifiedAt), isNull(accounts.disabledAt)))
    .all();

  for (const r of rows) {
    if (!isDigestHour(now, r.timeZone) || (r.lastSentAt && now.getTime() - r.lastSentAt.getTime() < 6 * DAY)) {
      run.skipped += 1;
      continue;
    }
    const cs = loadCourses(db, r.studentId, now);
    const digest = buildDigest({ now, timeZone: r.timeZone, courses: cs, since: r.lastSentAt, before: r.snapshot });
    // Mark first so a repeat tick can't double-send; the snapshot moves on even when nothing was worth sending.
    db.update(digestSettings)
      .set({ lastSentAt: now, snapshot: snapshotOf(cs), updatedAt: now })
      .where(eq(digestSettings.studentId, r.studentId))
      .run();
    if (digest.empty) {
      run.skipped += 1;
      continue;
    }
    const msg = digestMessage(
      r.email,
      r.username,
      digest,
      appLink(cfg, "/gradebook"),
      appLink(cfg, "/unsubscribe", { t: r.token }),
    );
    const result = await send({ ...msg, headers: listUnsubscribeHeaders(cfg, r.token) });
    if (result.ok) run.sent += 1;
    else {
      // Give the week back so the next tick tries again.
      run.failed += 1;
      db.update(digestSettings)
        .set({ lastSentAt: r.lastSentAt, snapshot: r.snapshot })
        .where(eq(digestSettings.studentId, r.studentId))
        .run();
    }
  }
  return run;
}
