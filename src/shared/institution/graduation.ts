/**
 * Graduation (restructure plan D22). A student has a graduation date with a source. From 30 days before it they are
 * reminded once; if the date moves they get one "date changed" note. On the date the account is closed (seat freed,
 * advisor cut off, 30 days to download, then deletion, all through `markLeft`), but ONLY when the date is official
 * (source "workday"). A date from the student's own report or profile, or one the Administrator typed, never closes
 * anything by itself: the Administrator confirms the list. Everything takes the time as an argument so a test runs it with a fake clock. No Next
 * imports.
 */

import { and, eq, isNotNull, isNull, lte } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { markLeft } from "./license-end";

const DAY = 86_400_000;
export const GRADUATION_REMINDER_DAYS = 30;

export type GraduationSource = "workday" | "administrator" | "student_report" | "profile";
/** A higher number wins: an official date is never replaced by one the student typed or uploaded. */
const RANK: Record<GraduationSource, number> = { profile: 1, student_report: 2, administrator: 3, workday: 4 };

export type SetResult = { ok: true; changed: boolean } | { ok: false; message: string };

/** Sets (or clears, with null) a student's graduation date. A lower-ranked source cannot replace a Workday date. */
export function setGraduationDate(
  db: Db,
  institutionId: string,
  studentId: string,
  date: Date | null,
  source: GraduationSource,
): SetResult {
  const s = db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.institutionId, institutionId)))
    .get();
  if (!s) return { ok: false, message: "That student isn't in your institution." };
  if (date && Number.isNaN(date.getTime())) return { ok: false, message: "That isn't a date." };
  const current = s.graduationDateSource as GraduationSource | null;
  if (current && RANK[current] > RANK[source])
    return { ok: false, message: "This date comes from your institution's records and can't be replaced here." };
  const changed = (s.graduationDate?.getTime() ?? null) !== (date?.getTime() ?? null);
  db.update(students)
    .set({ graduationDate: date, graduationDateSource: date ? source : null })
    .where(eq(students.id, studentId))
    .run();
  return { ok: true, changed };
}

export interface GraduationNotice {
  studentId: string;
  institutionId: string;
  kind: "reminder" | "changed";
  graduatesOn: Date;
  daysLeft: number;
}

const active = () => and(isNotNull(students.institutionId), isNull(students.leftAt), eq(students.onLeave, false));

/**
 * Notices now due, each once, and marks them sent. "reminder": the date is within 30 days and none was sent for it.
 * "changed": a reminder had been sent for an earlier date and the date has moved (to a later date, or a nearer one).
 * A date that moves out beyond 30 days sends the "changed" note and starts over, so the reminder fires again later.
 */
export function dueGraduationNotices(db: Db, now: Date = new Date()): GraduationNotice[] {
  const out: GraduationNotice[] = [];
  for (const s of db
    .select()
    .from(students)
    .where(and(active(), isNotNull(students.graduationDate)))
    .all()) {
    const date = s.graduationDate!;
    if (date.getTime() <= now.getTime()) continue; // already past: closing handles it
    const daysLeft = Math.ceil((date.getTime() - now.getTime()) / DAY);
    const within = daysLeft <= GRADUATION_REMINDER_DAYS;
    const sentFor = s.graduationNoticeFor?.getTime() ?? null;
    const base = { studentId: s.id, institutionId: s.institutionId!, graduatesOn: date, daysLeft };
    if (sentFor !== null && sentFor !== date.getTime()) {
      out.push({ ...base, kind: "changed" });
      db.update(students)
        .set({ graduationNoticeFor: within ? date : null })
        .where(eq(students.id, s.id))
        .run();
    } else if (sentFor === null && within) {
      out.push({ ...base, kind: "reminder" });
      db.update(students).set({ graduationNoticeFor: date }).where(eq(students.id, s.id)).run();
    }
  }
  return out;
}

/** The graduation date to show a student in the app, only inside the 30 days before it (else null). */
export function graduationBannerDate(
  graduatesOn: Date | null,
  inInstitution: boolean,
  now: Date = new Date(),
): Date | null {
  if (!graduatesOn || !inInstitution) return null;
  const left = Math.ceil((graduatesOn.getTime() - now.getTime()) / DAY);
  return left > 0 && left <= GRADUATION_REMINDER_DAYS ? graduatesOn : null;
}

export interface Graduating {
  studentId: string;
  institutionId: string;
  graduatedOn: Date;
  source: GraduationSource;
}

/** Students whose graduation date has passed and who are still enrolled, for one institution or all of them. */
function pastDate(db: Db, now: Date, institutionId?: string): Graduating[] {
  const rows = db
    .select()
    .from(students)
    .where(and(active(), isNotNull(students.graduationDate), lte(students.graduationDate, now)))
    .all();
  return rows
    .filter((s) => !institutionId || s.institutionId === institutionId)
    .map((s) => ({
      studentId: s.id,
      institutionId: s.institutionId!,
      graduatedOn: s.graduationDate!,
      source: (s.graduationDateSource ?? "profile") as GraduationSource,
    }));
}

/** The people past their graduation date whose closing waits for the Administrator (the date is not from Workday). */
export const awaitingConfirmation = (db: Db, institutionId: string, now: Date = new Date()): Graduating[] =>
  pastDate(db, now, institutionId).filter((g) => g.source !== "workday");

/** Students whose date is official and has passed: these close on their own. Returns who was closed. */
export function closeGraduated(db: Db, now: Date = new Date()): Graduating[] {
  const closed: Graduating[] = [];
  for (const g of pastDate(db, now).filter((x) => x.source === "workday")) {
    if (markLeft(db, g.institutionId, g.studentId, now).ok) closed.push(g);
  }
  return closed;
}

/**
 * The Administrator confirms graduates whose date is not official. Only students of that institution who are past
 * their date and still waiting can be closed; anyone else in the list is skipped. Returns who was closed.
 */
export function confirmGraduating(
  db: Db,
  institutionId: string,
  studentIds: string[],
  now: Date = new Date(),
): Graduating[] {
  const waiting = new Map(awaitingConfirmation(db, institutionId, now).map((g) => [g.studentId, g]));
  const closed: Graduating[] = [];
  for (const id of studentIds) {
    const g = waiting.get(id);
    if (g && markLeft(db, institutionId, id, now).ok) closed.push(g);
  }
  return closed;
}
