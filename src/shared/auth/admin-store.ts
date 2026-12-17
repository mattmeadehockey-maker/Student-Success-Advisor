/**
 * What the Admin page reads and changes. This is the one place that reads across accounts on purpose (every
 * other query is scoped to the signed-in student); it never returns password hashes or saved keys.
 * No cookies or Next imports, so tests run it on an in-memory database.
 */

import { and, count, desc, eq, gte, inArray, isNotNull, max, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  accountProfiles,
  accounts,
  adminEvents,
  courses,
  invites,
  semesters,
  institutions,
  sessions,
  students,
  studentIntegrations,
  syllabusDocs,
  syncState,
  transcriptImports,
  usageEvents,
} from "@/shared/db/schema";
import {
  READABLE_FEATURES,
  USAGE_FEATURES,
  usageDay,
  type ReadableFeature,
  type UsageFeature,
} from "@/shared/usage/usage";
import { deleteSessionsFor, findAccountByUsername } from "./accounts";

export interface AdminProfile {
  school: string | null;
  classYear: string | null;
  major: string | null;
  expectedGraduation: string | null;
  heardFrom: string | null;
  heardFromNote: string | null;
  /** "answered", "skipped", or "pending" (never asked or still open). */
  status: "answered" | "skipped" | "pending";
}

export interface AdminUserRow {
  id: string;
  /** The school covering this student (organization version), or null for an individual. */
  institutionId: string | null;
  institutionName: string | null;
  studentId: string;
  username: string;
  /** "First Last", or null for an account that never added a name. */
  fullName: string | null;
  email: string;
  verified: boolean;
  isOwner: boolean;
  disabled: boolean;
  createdAt: Date;
  lastActive: Date | null;
  courseCount: number;
  semesterCount: number;
  /** The four first-run steps, derived from the data (a closed checklist doesn't hide them here). */
  setup: { timezone: boolean; canvas: boolean; gemini: boolean; syllabus: boolean };
  setupDone: number;
  syllabiConfirmed: number;
  transcriptApplied: boolean;
  lastCanvasSync: Date | null;
  timezone: string;
  profile: AdminProfile;
  /** The label of the invite they signed up with, if any. */
  inviteLabel: string | null;
  /** Distinct days in the last 30 on which they used a counted feature. */
  activeDays30: number;
  /** The most recent day ("YYYY-MM-DD", UTC) each feature was used. */
  lastUsed: Partial<Record<ReadableFeature, string>>;
}

export interface UserFilter {
  search?: string;
  school?: string;
  classYear?: string;
  heardFrom?: string;
  /** "individual" = not in any school; a school id = only that school's students. */
  scope?: string;
}

const lower = (v: string | null | undefined) => (v ?? "").toLowerCase();

export function listUsers(db: Db, filter: UserFilter | string = {}, now: Date = new Date()): AdminUserRow[] {
  const f: UserFilter = typeof filter === "string" ? { search: filter } : filter;
  const lastActive = db
    .select({ accountId: sessions.accountId, at: max(sessions.lastUsedAt).as("at") })
    .from(sessions)
    .groupBy(sessions.accountId)
    .as("last_active");
  const rows = db
    .select({
      id: accounts.id,
      studentId: sql<string>`${accounts.studentId}`,
      username: accounts.username,
      fullName: students.name,
      lastName: students.lastName,
      email: accounts.email,
      emailVerifiedAt: accounts.emailVerifiedAt,
      isOwner: accounts.isOwner,
      disabledAt: accounts.disabledAt,
      createdAt: accounts.createdAt,
      lastActive: lastActive.at,
      timezone: students.timezone,
      timezoneSet: students.timezoneSet,
      institutionId: students.institutionId,
      institutionName: institutions.name,
    })
    .from(accounts)
    .innerJoin(students, eq(students.id, accounts.studentId))
    .leftJoin(institutions, eq(institutions.id, students.institutionId))
    .leftJoin(lastActive, eq(lastActive.accountId, accounts.id))
    .orderBy(desc(accounts.createdAt))
    .all();
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.studentId);
  const accountIds = rows.map((r) => r.id);
  const byStudent = <T extends { studentId: string }>(list: T[]) => new Map(list.map((x) => [x.studentId, x]));
  const counts = (table: typeof courses | typeof semesters) =>
    new Map(
      db
        .select({ studentId: table.studentId, n: count() })
        .from(table)
        .where(inArray(table.studentId, ids))
        .groupBy(table.studentId)
        .all()
        .map((r) => [r.studentId, Number(r.n)]),
    );
  const courseCounts = counts(courses);
  const semesterCounts = counts(semesters);
  const syllabi = new Map(
    db
      .select({ studentId: syllabusDocs.studentId, n: count() })
      .from(syllabusDocs)
      .where(and(inArray(syllabusDocs.studentId, ids), eq(syllabusDocs.status, "confirmed")))
      .groupBy(syllabusDocs.studentId)
      .all()
      .map((r) => [r.studentId, Number(r.n)]),
  );
  const transcripts = new Set(
    db
      .select({ studentId: transcriptImports.studentId })
      .from(transcriptImports)
      .where(and(inArray(transcriptImports.studentId, ids), isNotNull(transcriptImports.appliedAt)))
      .all()
      .map((r) => r.studentId),
  );
  const canvasSync = new Map(
    db
      .select({ studentId: syncState.studentId, at: max(syncState.lastSyncedAt) })
      .from(syncState)
      .where(inArray(syncState.studentId, ids))
      .groupBy(syncState.studentId)
      .all()
      .map((r) => [r.studentId, r.at == null ? null : new Date(Number(r.at))]),
  );
  const integrations = byStudent(
    db.select().from(studentIntegrations).where(inArray(studentIntegrations.studentId, ids)).all(),
  );
  const profiles = byStudent(db.select().from(accountProfiles).where(inArray(accountProfiles.studentId, ids)).all());
  const inviteLabels = new Map(
    db
      .select({ accountId: invites.usedByAccountId, label: invites.label })
      .from(invites)
      .where(inArray(invites.usedByAccountId, accountIds))
      .all()
      .map((r) => [r.accountId, r.label]),
  );

  const since = usageDay(new Date(now.getTime() - 30 * 86_400_000));
  const usage = db
    .select({ studentId: usageEvents.studentId, feature: usageEvents.feature, day: usageEvents.day })
    .from(usageEvents)
    .where(and(inArray(usageEvents.studentId, ids), gte(usageEvents.day, since)))
    .all();
  const activeDays = new Map<string, Set<string>>();
  const lastUsed = new Map<string, Partial<Record<ReadableFeature, string>>>();
  for (const u of usage) {
    (activeDays.get(u.studentId) ?? activeDays.set(u.studentId, new Set()).get(u.studentId)!).add(u.day);
    const mine = lastUsed.get(u.studentId) ?? lastUsed.set(u.studentId, {}).get(u.studentId)!;
    const feature = u.feature as ReadableFeature;
    if (READABLE_FEATURES.includes(feature) && (mine[feature] ?? "") < u.day) mine[feature] = u.day;
  }

  const q = (f.search ?? "").trim().toLowerCase();
  const users = rows.map((r): AdminUserRow => {
    const integ = integrations.get(r.studentId);
    const syllabiConfirmed = syllabi.get(r.studentId) ?? 0;
    const setup = {
      timezone: r.timezoneSet,
      canvas: !!(integ?.canvasBaseUrl || integ?.canvasTokenEnc || integ?.canvasIcsUrlEnc),
      gemini: !!integ?.geminiKeyEnc,
      syllabus: syllabiConfirmed > 0,
    };
    const p = profiles.get(r.studentId);
    return {
      id: r.id,
      institutionId: r.institutionId,
      institutionName: r.institutionName,
      studentId: r.studentId,
      username: r.username,
      fullName: r.lastName ? r.fullName : null,
      email: r.email,
      verified: r.emailVerifiedAt !== null,
      isOwner: r.isOwner,
      disabled: r.disabledAt !== null,
      createdAt: r.createdAt,
      // A subquery's max() comes back as the raw number.
      lastActive: r.lastActive == null ? null : new Date(Number(r.lastActive)),
      courseCount: courseCounts.get(r.studentId) ?? 0,
      semesterCount: semesterCounts.get(r.studentId) ?? 0,
      setup,
      setupDone: Object.values(setup).filter(Boolean).length,
      syllabiConfirmed,
      transcriptApplied: transcripts.has(r.studentId),
      lastCanvasSync: canvasSync.get(r.studentId) ?? null,
      timezone: r.timezone,
      profile: {
        school: p?.school ?? null,
        classYear: p?.classYear ?? null,
        major: p?.major ?? null,
        expectedGraduation: p?.expectedGraduation ?? null,
        heardFrom: p?.heardFrom ?? null,
        heardFromNote: p?.heardFromNote ?? null,
        status: p?.completedAt ? "answered" : p?.skippedAt ? "skipped" : "pending",
      },
      inviteLabel: inviteLabels.get(r.id) ?? null,
      activeDays30: activeDays.get(r.studentId)?.size ?? 0,
      lastUsed: lastUsed.get(r.studentId) ?? {},
    };
  });

  return users.filter((u) => {
    if (q) {
      const hay = [u.username, u.fullName, u.email, u.profile.school, u.profile.major, u.inviteLabel].map(lower);
      if (!hay.some((h) => h.includes(q))) return false;
    }
    if (f.school && lower(u.profile.school) !== f.school.toLowerCase()) return false;
    if (f.scope === "individual" && u.institutionId !== null) return false;
    if (f.scope && f.scope !== "individual" && u.institutionId !== f.scope) return false;
    if (f.classYear && u.profile.classYear !== f.classYear) return false;
    if (f.heardFrom && u.profile.heardFrom !== f.heardFrom) return false;
    return true;
  });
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

export interface SiteInsights {
  /** Accounts that finished each setup step, out of `accounts`. */
  setup: { timezone: number; canvas: number; gemini: number; syllabus: number };
  /** Accounts that used a counted feature in the last 7 days. */
  weeklyUsers: number;
  /** Feature use over the last 7 days: days of use, summed over accounts, and how many accounts used it. */
  features: { feature: UsageFeature; accounts: number; uses: number }[];
  /** Counts of what people said, most common first. */
  schools: { name: string; n: number }[];
  classYears: { name: string; n: number }[];
  heardFrom: { name: string; n: number }[];
  profilesAnswered: number;
}

const tally = (values: (string | null)[]) => {
  // Counted ignoring case ("Babson" and "babson" are one school), shown as first written.
  const m = new Map<string, { name: string; n: number }>();
  for (const v of values) {
    if (!v) continue;
    const e = m.get(v.toLowerCase());
    if (e) e.n += 1;
    else m.set(v.toLowerCase(), { name: v, n: 1 });
  }
  return [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
};

/** Roll-ups for the Site page, built from the same rows as the Users page. */
export function siteInsights(db: Db, now: Date = new Date()): SiteInsights {
  const users = listUsers(db, {}, now);
  const since = usageDay(new Date(now.getTime() - 7 * 86_400_000));
  const week = db
    .select({
      studentId: usageEvents.studentId,
      feature: usageEvents.feature,
      uses: sql<number>`sum(${usageEvents.count})`,
    })
    .from(usageEvents)
    .where(gte(usageEvents.day, since))
    .groupBy(usageEvents.studentId, usageEvents.feature)
    .all();
  const accountStudents = new Set(users.map((u) => u.studentId));
  const mine = week.filter((w) => accountStudents.has(w.studentId));
  return {
    setup: {
      timezone: users.filter((u) => u.setup.timezone).length,
      canvas: users.filter((u) => u.setup.canvas).length,
      gemini: users.filter((u) => u.setup.gemini).length,
      syllabus: users.filter((u) => u.setup.syllabus).length,
    },
    weeklyUsers: new Set(mine.map((w) => w.studentId)).size,
    features: USAGE_FEATURES.map((feature) => {
      const rows = mine.filter((w) => w.feature === feature);
      return { feature, accounts: rows.length, uses: rows.reduce((t, r) => t + Number(r.uses), 0) };
    }).filter((x) => x.uses > 0),
    schools: tally(users.map((u) => u.profile.school?.trim() || null)),
    classYears: tally(users.map((u) => u.profile.classYear)),
    heardFrom: tally(users.map((u) => u.profile.heardFrom ?? (u.inviteLabel ? "invite" : null))),
    profilesAnswered: users.filter((u) => u.profile.status === "answered").length,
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

export function setAdmin(db: Db, accountId: string, isOwner: boolean): void {
  db.update(accounts).set({ isOwner }).where(eq(accounts.id, accountId)).run();
}

export function adminCount(db: Db): number {
  return Number(
    db
      .select({ n: count() })
      .from(accounts)
      .where(and(eq(accounts.isOwner, true), sql`${accounts.disabledAt} IS NULL`))
      .get()?.n ?? 0,
  );
}

/** For the command line: make a username an admin (or not). Returns false when there's no such account. */
export function grantAdminByUsername(db: Db, username: string, isOwner: boolean): boolean {
  const account = findAccountByUsername(db, username);
  if (!account) return false;
  setAdmin(db, account.id, isOwner);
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
