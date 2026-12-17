/**
 * Works out, for each student, the facts the email engine and the admin lists use: a lifecycle stage, a few plain
 * signals, whether a semester is in progress, and an engagement score (0-100). Recomputed about daily and stored in
 * student_segments. Nothing here is typed in by hand, and no email ever tells a student a label: these only decide
 * who gets what, and let you filter the admin list. No Next imports.
 */

import { and, count, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  accounts,
  courses,
  emailSends,
  sessions,
  siteSettings,
  studentSegments,
  students,
  usageEvents,
} from "@/shared/db/schema";
import { summarizeCourse, type CourseBundle } from "@/shared/db/mappers";
import { withDefaultScale } from "@/shared/data/gpa-store";
import { withCourseLabel } from "@/shared/lib/course-name";

const DAY = 24 * 60 * 60_000;

export const STAGES = ["new", "stalled_setup", "active", "cooling", "dormant", "lapsed"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  new: "New",
  stalled_setup: "Stalled setup",
  active: "Active",
  cooling: "Cooling",
  dormant: "Dormant",
  lapsed: "Lapsed",
};

export const SIGNALS = ["below_target", "heavy_week", "on_track"] as const;
export type Signal = (typeof SIGNALS)[number];

export const SIGNAL_LABELS: Record<Signal, string> = {
  below_target: "A course is below its goal",
  heavy_week: "4 or more things due this week",
  on_track: "Every graded course is at its goal",
};

/** Where in its life an account is. Lapsed wins over everything, so the "only account email" rule can't be dodged. */
export function classifyStage(i: {
  now: Date;
  signedUpAt: Date;
  setupDone: boolean;
  lastActiveAt: Date | null;
}): Stage {
  const nowMs = i.now.getTime();
  const sinceActive = (nowMs - (i.lastActiveAt ?? i.signedUpAt).getTime()) / DAY;
  const age = (nowMs - i.signedUpAt.getTime()) / DAY;
  if (sinceActive > 60) return "lapsed";
  if (!i.setupDone) return age < 7 ? "new" : "stalled_setup";
  if (sinceActive <= 7) return "active";
  if (sinceActive <= 21) return "cooling";
  return "dormant";
}

/** 0-100: days used in the last 30 (half), different features used (a fifth), and clicks or returns from email (the rest). */
export function engagementScore(i: { activeDays30: number; features30: number; emailResponses30: number }): number {
  const days = (Math.min(i.activeDays30, 12) / 12) * 50;
  const features = (Math.min(i.features30, 5) / 5) * 20;
  const email = (Math.min(i.emailResponses30, 3) / 3) * 30;
  return Math.round(days + features + email);
}

export type Letters = Record<string, { letter: string | null; percent: number | null }>;

export interface Segment {
  stage: Stage;
  signals: Signal[];
  betweenTerms: boolean;
  engagement: number;
  /** Each course's standing now, and at the refresh before this one (null the first time). */
  letters: Letters;
  prevLetters: Letters | null;
}

const dayStr = (d: Date) => d.toISOString().slice(0, 10);

/** Course start dates are plain "YYYY-MM-DD" strings; a term is taken to run about 20 weeks from its start. */
const TERM_DAYS = 140;

export function computeSegment(db: Db, studentId: string, now: Date): Segment {
  const acct = db
    .select({
      signedUpAt: students.createdAt,
      setupDone: students.onboardingDoneAt,
      lastActive: sql<
        number | null
      >`(select max(${sessions.lastUsedAt}) from ${sessions} where ${sessions.accountId} = ${accounts.id})`,
    })
    .from(students)
    .innerJoin(accounts, eq(accounts.studentId, students.id))
    .where(eq(students.id, studentId))
    .get();
  if (!acct) return { stage: "new", signals: [], betweenTerms: false, engagement: 0, letters: {}, prevLetters: null };
  const lastActiveAt = acct.lastActive ? new Date(acct.lastActive) : null;
  const stage = classifyStage({ now, signedUpAt: acct.signedUpAt, setupDone: !!acct.setupDone, lastActiveAt });

  const since = dayStr(new Date(now.getTime() - 30 * DAY));
  const usage = db
    .select({ day: usageEvents.day, feature: usageEvents.feature })
    .from(usageEvents)
    .where(and(eq(usageEvents.studentId, studentId), gte(usageEvents.day, since)))
    .all();
  const responses =
    db
      .select({ n: count() })
      .from(emailSends)
      .where(
        and(
          eq(emailSends.studentId, studentId),
          gte(emailSends.createdAt, new Date(now.getTime() - 30 * DAY)),
          sql`(${emailSends.clickedAt} is not null or ${emailSends.returnedAt} is not null)`,
        ),
      )
      .get()?.n ?? 0;
  const engagement = engagementScore({
    activeDays30: new Set(usage.map((u) => u.day)).size,
    features30: new Set(usage.map((u) => u.feature)).size,
    emailResponses30: Number(responses),
  });

  const rows = db.query.courses
    .findMany({
      where: eq(courses.studentId, studentId),
      with: { categories: true, scale: true, assignments: true, gradeRules: true },
    })
    .sync();
  const bundles = withDefaultScale(db, studentId, rows.map(withCourseLabel)) as CourseBundle[];
  const signals: Signal[] = [];
  let dueThisWeek = 0;
  let graded = 0;
  let below = 0;
  const today = dayStr(now);
  let inProgress = false;
  const letters: Letters = {};
  for (const b of bundles) {
    const s = summarizeCourse(b, now);
    letters[b.id] = { letter: s.current.letter, percent: s.current.percent };
    if (s.current.percent !== null && s.goalState === "chosen") {
      graded += 1;
      if (s.current.percent < s.targetPercent) below += 1;
    }
    for (const a of b.assignments)
      if (
        a.dueAt &&
        (a.status === "upcoming" || a.status === "missing") &&
        a.dueAt.getTime() >= now.getTime() &&
        a.dueAt.getTime() < now.getTime() + 7 * DAY
      )
        dueThisWeek += 1;
    const start = Date.parse(`${b.termStartDate}T00:00:00Z`);
    if (Number.isFinite(start) && today >= b.termStartDate && now.getTime() <= start + TERM_DAYS * DAY)
      inProgress = true;
    // Odd term dates: anything due in the next three weeks or in the last week means the term is on.
    if (
      b.assignments.some(
        (a) => a.dueAt && a.dueAt.getTime() >= now.getTime() - 7 * DAY && a.dueAt.getTime() <= now.getTime() + 21 * DAY,
      )
    )
      inProgress = true;
  }
  if (below > 0) signals.push("below_target");
  if (dueThisWeek >= 4) signals.push("heavy_week");
  if (graded > 0 && below === 0) signals.push("on_track");
  return { stage, signals, betweenTerms: bundles.length > 0 && !inProgress, engagement, letters, prevLetters: null };
}

/** Recomputes one student's segment and stores it. */
export function refreshSegment(db: Db, studentId: string, now: Date = new Date()): Segment {
  const seg = computeSegment(db, studentId, now);
  // What the last refresh saw becomes "before", so the engine can tell a course changed letter in between.
  seg.prevLetters =
    db
      .select({ l: studentSegments.letters })
      .from(studentSegments)
      .where(eq(studentSegments.studentId, studentId))
      .get()?.l ?? null;
  db.insert(studentSegments)
    .values({
      studentId,
      stage: seg.stage,
      signals: seg.signals,
      betweenTerms: seg.betweenTerms,
      engagement: seg.engagement,
      letters: seg.letters,
      prevLetters: seg.prevLetters,
      computedAt: now,
    })
    .onConflictDoUpdate({
      target: studentSegments.studentId,
      set: {
        stage: seg.stage,
        signals: seg.signals,
        betweenTerms: seg.betweenTerms,
        engagement: seg.engagement,
        letters: seg.letters,
        prevLetters: seg.prevLetters,
        computedAt: now,
      },
    })
    .run();
  return seg;
}

/** The stored segment, recomputed first when it is missing or older than `maxAgeHours`. */
export function getSegment(db: Db, studentId: string, now: Date = new Date(), maxAgeHours = 26): Segment {
  const row = db.select().from(studentSegments).where(eq(studentSegments.studentId, studentId)).get();
  if (row && now.getTime() - row.computedAt.getTime() < maxAgeHours * 3_600_000)
    return {
      stage: row.stage as Stage,
      signals: row.signals as Signal[],
      betweenTerms: row.betweenTerms,
      engagement: row.engagement,
      letters: row.letters ?? {},
      prevLetters: row.prevLetters ?? null,
    };
  return refreshSegment(db, studentId, now);
}

const DAY_KEY = "email_segments_day";

/** Recomputes everyone once per UTC day (the first engine tick of the day does it). Returns how many, or 0 if done today. */
export function refreshAllSegmentsDaily(db: Db, now: Date = new Date()): number {
  const today = dayStr(now);
  const last = db.select({ v: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, DAY_KEY)).get()?.v;
  if (last === today) return 0;
  const ids = db
    .select({ id: sql<string>`${accounts.studentId}` })
    .from(accounts)
    .where(isNotNull(accounts.emailVerifiedAt))
    .all()
    .map((r) => r.id);
  for (const id of ids) refreshSegment(db, id, now);
  db.insert(siteSettings)
    .values({ key: DAY_KEY, value: today })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: today, updatedAt: new Date() } })
    .run();
  return ids.length;
}
