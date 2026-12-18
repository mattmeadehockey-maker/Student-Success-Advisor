/**
 * Ending a license, leaving, and leave of absence (restructure plan 7.10, 7.11). Everything takes the time as an argument so a
 * test can run the whole 30 days with a fake clock. No Next imports. The deletion is permanent: it refuses to run before
 * `delete_after`, is safe to run twice, and the caller backs the database up first.
 */

import { and, eq, inArray, isNotNull, lte } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, institutions, institutionStaff, students } from "@/shared/db/schema";
import { deleteAccountAndData } from "@/shared/auth/accounts";
import { createEmailToken } from "@/shared/auth/email-tokens";
import { capacityOf } from "./capacity";
import { unassignStudent } from "./assignments";

export const CLOSING_DAYS = 30;
export const REMINDER_DAYS = [7, 21, 28] as const;
const DAY = 86_400_000;

export interface Person {
  accountId: string;
  username: string;
  email: string;
  personalEmail: string | null;
  role: "student" | "advisor" | "administrator";
}

/** Everyone at an institution with an account: students, advisors, Administrators. */
export function peopleOf(db: Db, institutionId: string): Person[] {
  const rows = db
    .select({
      accountId: accounts.id,
      username: accounts.username,
      email: accounts.email,
      personalEmail: accounts.personalEmail,
      verified: accounts.personalEmailVerifiedAt,
    })
    .from(students)
    .innerJoin(accounts, eq(accounts.studentId, students.id))
    .where(eq(students.institutionId, institutionId))
    .all();
  const staff = db
    .select({
      accountId: accounts.id,
      username: accounts.username,
      email: accounts.email,
      personalEmail: accounts.personalEmail,
      verified: accounts.personalEmailVerifiedAt,
      role: institutionStaff.role,
    })
    .from(institutionStaff)
    .innerJoin(accounts, eq(accounts.id, institutionStaff.accountId))
    .where(and(eq(institutionStaff.institutionId, institutionId), eq(institutionStaff.status, "active")))
    .all();
  const clean = (r: { personalEmail: string | null; verified: Date | null }) => (r.verified ? r.personalEmail : null);
  return [
    ...rows.map((r) => ({ ...r, personalEmail: clean(r), role: "student" as const })),
    ...staff.map((r) => ({ ...r, personalEmail: clean(r) })),
  ];
}

export type StartResult = { ok: true; deleteAfter: Date } | { ok: false; message: string };

/** The Owner ends the license: 30 days to download, then everything goes. Staff turn read only; students carry on. */
export function startClosing(db: Db, institutionId: string, now: Date = new Date()): StartResult {
  const row = db.select().from(institutions).where(eq(institutions.id, institutionId)).get();
  if (!row) return { ok: false, message: "That institution no longer exists." };
  if (row.status === "closing") return { ok: false, message: "This license is already ending." };
  if (row.status === "ended" || row.status === "closed")
    return { ok: false, message: "This license has already ended." };
  const deleteAfter = new Date(now.getTime() + CLOSING_DAYS * DAY);
  db.update(institutions)
    .set({ status: "closing", closingStartedAt: now, deleteAfter, closingNoticeDay: 0 })
    .where(eq(institutions.id, institutionId))
    .run();
  return { ok: true, deleteAfter };
}

/** Stops a closing that was a mistake, while there is still time. */
export function cancelClosing(db: Db, institutionId: string): boolean {
  return !!db
    .update(institutions)
    .set({ status: "licensed", closingStartedAt: null, deleteAfter: null, closingNoticeDay: 0 })
    .where(and(eq(institutions.id, institutionId), eq(institutions.status, "closing")))
    .returning({ id: institutions.id })
    .get();
}

export const isClosing = (status: string) => status === "closing";

/** A link good for 30 days that downloads this person's data without signing in (their school account may be gone). */
export const exportLinkToken = (db: Db, accountId: string, email: string, now: Date = new Date()) =>
  createEmailToken(db, { accountId, email, purpose: "export", now });

/** The reminder day (7, 21 or 28) that is now due for each closing institution, once. Marks it as sent. */
export function dueReminders(
  db: Db,
  now: Date = new Date(),
): { institutionId: string; day: number; daysLeft: number }[] {
  const out: { institutionId: string; day: number; daysLeft: number }[] = [];
  for (const i of db.select().from(institutions).where(eq(institutions.status, "closing")).all()) {
    if (!i.closingStartedAt) continue;
    const days = Math.floor((now.getTime() - i.closingStartedAt.getTime()) / DAY);
    const due = REMINDER_DAYS.filter((d) => d <= days && d > i.closingNoticeDay).at(-1);
    if (!due) continue;
    db.update(institutions).set({ closingNoticeDay: due }).where(eq(institutions.id, i.id)).run();
    out.push({ institutionId: i.id, day: due, daysLeft: Math.max(0, CLOSING_DAYS - days) });
  }
  return out;
}

// ---- A student who leaves, or goes on leave ---------------------------------------------------------------------

export type MarkResult = { ok: true; deleteAfter?: Date } | { ok: false; message: string };

function studentOf(db: Db, institutionId: string, studentId: string) {
  return db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.institutionId, institutionId)))
    .get();
}

/** The student has left: the seat is freed and the advisor cut off now; the account is deleted after 30 days. */
export function markLeft(db: Db, institutionId: string, studentId: string, now: Date = new Date()): MarkResult {
  if (!studentOf(db, institutionId, studentId))
    return { ok: false, message: "That student isn't in your institution." };
  const deleteAfter = new Date(now.getTime() + CLOSING_DAYS * DAY);
  db.update(students)
    .set({ institutionId: null, leftAt: now, deleteAfter, onLeave: false }) // a trigger writes the assignment history
    .where(eq(students.id, studentId))
    .run();
  return { ok: true, deleteAfter };
}

/** Leave of absence: seat freed and staff view off, data kept. Coming back needs a free seat. */
export function setOnLeave(db: Db, institutionId: string, studentId: string, on: boolean): MarkResult {
  const s = studentOf(db, institutionId, studentId);
  if (!s) return { ok: false, message: "That student isn't in your institution." };
  if (s.onLeave === on) return { ok: true };
  if (!on && capacityOf(db, institutionId).full)
    return { ok: false, message: "There is no free seat for them to return to." };
  if (on) unassignStudent(db, studentId);
  db.update(students).set({ onLeave: on }).where(eq(students.id, studentId)).run();
  return { ok: true };
}

// ---- The deletion -----------------------------------------------------------------------------------------------

export interface DeletionCounts {
  students: number;
  staff: number;
  institutions: number;
}

const INSTITUTION_TABLES = [
  "institution_connections",
  "sso_identities",
  "institution_setup_links",
  "invites",
  "student_groups",
  "announcements",
  "library_docs",
  "knowledge_chunks",
  "school_settings",
  "shared_syllabi",
  "advisor_activity",
] as const;

/**
 * Deletes what is due: students marked Left whose 30 days are up, and every account and record of institutions whose
 * license-ending window is over. The `institutions` row stays, with no personal data. `removeUploads` is called for each
 * deleted student so their files go too. Returns what it deleted, counts only.
 */
export function deleteDue(db: Db, now: Date, removeUploads: (studentId: string) => void): DeletionCounts {
  const counts: DeletionCounts = { students: 0, staff: 0, institutions: 0 };
  const dropStudent = (studentId: string) => {
    const acc = db.select({ id: accounts.id }).from(accounts).where(eq(accounts.studentId, studentId)).get();
    if (acc) deleteAccountAndData(db, acc.id);
    else db.delete(students).where(eq(students.id, studentId)).run();
    removeUploads(studentId);
    counts.students++;
  };
  for (const s of db
    .select({ id: students.id })
    .from(students)
    .where(and(isNotNull(students.deleteAfter), lte(students.deleteAfter, now)))
    .all())
    dropStudent(s.id);

  for (const inst of db
    .select()
    .from(institutions)
    .where(
      and(eq(institutions.status, "closing"), isNotNull(institutions.deleteAfter), lte(institutions.deleteAfter, now)),
    )
    .all()) {
    for (const s of db.select({ id: students.id }).from(students).where(eq(students.institutionId, inst.id)).all())
      dropStudent(s.id);
    const staff = db
      .select({ id: institutionStaff.accountId })
      .from(institutionStaff)
      .where(eq(institutionStaff.institutionId, inst.id))
      .all();
    if (staff.length) {
      db.delete(accounts)
        .where(
          and(
            inArray(
              accounts.id,
              staff.map((x) => x.id),
            ),
            eq(accounts.role, "staff"),
          ),
        )
        .run();
      counts.staff += staff.length;
    }
    for (const table of INSTITUTION_TABLES)
      db.$client.prepare(`delete from "${table}" where institution_id = ?`).run(inst.id);
    db.update(institutions)
      .set({
        status: "closed",
        advisorViewEnabled: false,
        emailDomains: null,
        priceNote: null,
        aiMonthlyCapPerStudent: null,
      })
      .where(eq(institutions.id, inst.id))
      .run();
    counts.institutions++;
  }
  return counts;
}
