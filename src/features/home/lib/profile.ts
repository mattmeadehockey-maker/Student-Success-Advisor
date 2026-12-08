/**
 * The optional "tell us about yourself" answers. No cookies or Next imports, so tests run it on an in-memory
 * database. Everything is optional; closing the card (answering or skipping) is permanent.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accountProfiles, CLASS_YEARS, HEARD_FROM } from "@/shared/db/schema";

export const CLASS_YEAR_LABELS: Record<(typeof CLASS_YEARS)[number], string> = {
  "first-year": "First-year",
  sophomore: "Sophomore",
  junior: "Junior",
  senior: "Senior",
  graduate: "Graduate student",
  other: "Other",
};

export const HEARD_FROM_LABELS: Record<(typeof HEARD_FROM)[number], string> = {
  friend: "A friend",
  invite: "An invite from Matt",
  social: "Social media",
  class: "A class or club",
  search: "Searching online",
  other: "Somewhere else",
};

export interface ProfileInput {
  school: string | null;
  classYear: (typeof CLASS_YEARS)[number] | null;
  major: string | null;
  expectedGraduation: string | null;
  heardFrom: (typeof HEARD_FROM)[number] | null;
  heardFromNote: string | null;
}

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim().slice(0, max);
  return t || null;
};
const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

export function parseProfile(fd: FormData): ProfileInput {
  return {
    school: clean(fd.get("school"), 80),
    classYear: oneOf(CLASS_YEARS, fd.get("classYear")),
    major: clean(fd.get("major"), 80),
    expectedGraduation: clean(fd.get("expectedGraduation"), 30),
    heardFrom: oneOf(HEARD_FROM, fd.get("heardFrom")),
    heardFromNote: clean(fd.get("heardFromNote"), 120),
  };
}

/** The saved answers, or empty ones when none were given. */
export function getProfile(db: Db, studentId: string): ProfileInput {
  const row = db.select().from(accountProfiles).where(eq(accountProfiles.studentId, studentId)).get();
  return {
    school: row?.school ?? null,
    classYear: row?.classYear ?? null,
    major: row?.major ?? null,
    expectedGraduation: row?.expectedGraduation ?? null,
    heardFrom: row?.heardFrom ?? null,
    heardFromNote: row?.heardFromNote ?? null,
  };
}

/** Whether Home should still show the card: nothing saved, answered or skipped yet. */
export function profileCardOpen(db: Db, studentId: string): boolean {
  const row = db.select().from(accountProfiles).where(eq(accountProfiles.studentId, studentId)).get();
  return !row || (!row.completedAt && !row.skippedAt);
}

export function saveProfile(db: Db, studentId: string, input: ProfileInput, now: Date = new Date()): void {
  db.insert(accountProfiles)
    .values({ studentId, ...input, completedAt: now })
    .onConflictDoUpdate({ target: accountProfiles.studentId, set: { ...input, completedAt: now, skippedAt: null } })
    .run();
}

export function skipProfile(db: Db, studentId: string, now: Date = new Date()): void {
  db.insert(accountProfiles)
    .values({ studentId, skippedAt: now })
    .onConflictDoUpdate({ target: accountProfiles.studentId, set: { skippedAt: now } })
    .run();
}
