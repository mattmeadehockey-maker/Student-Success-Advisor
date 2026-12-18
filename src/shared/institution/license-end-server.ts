import "server-only";

/** The parts of ending a license that send email and touch files: the notice, reminders, the daily sweep. */

import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { sendLogged } from "@/shared/auth/mailer";
import { deleteStudentUploads } from "@/features/courses/syllabus/uploads";
import { db } from "@/shared/db/client";
import { accounts, institutions, students } from "@/shared/db/schema";
import { appLink, emailConfig } from "@/shared/email/config";
import { graduationNoticeMessage, licenseEndingMessage, studentLeftMessage } from "@/shared/email/templates";
import { closeGraduated, confirmGraduating, dueGraduationNotices } from "./graduation";
import { deleteDue, dueReminders, exportLinkToken, markLeft, peopleOf, startClosing, type Person } from "./license-end";

const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

async function mailPeople(institutionId: string, reminder: boolean, now: Date) {
  const inst = db.select().from(institutions).where(eq(institutions.id, institutionId)).get();
  if (!inst?.deleteAfter) return;
  const cfg = emailConfig();
  const settingsLink = appLink(cfg, "/settings");
  for (const p of peopleOf(db, institutionId)) {
    const addresses = [p.email, p.personalEmail].filter((x): x is string => !!x);
    for (const to of addresses) {
      const token = exportLinkToken(db, p.accountId, to, now);
      await sendLogged(
        "license-ending",
        licenseEndingMessage(to, {
          institutionName: inst.name,
          endsOn: fmt(inst.deleteAfter),
          exportLink: appLink(cfg, `/export/${token}`),
          reminder,
          settingsLink,
        }),
      );
    }
  }
}

/** The Owner ends a license: the 30 days start, and everyone is emailed their own download link. */
export async function beginClosing(institutionId: string, now: Date = new Date()) {
  const r = startClosing(db, institutionId, now);
  if (r.ok) await mailPeople(institutionId, false, now);
  return r;
}

/** An Administrator marks a student as left: they get 30 days and their own download link. */
export async function leaveStudent(institutionId: string, studentId: string, now: Date = new Date()) {
  const row = db
    .select({
      email: accounts.email,
      personal: accounts.personalEmail,
      verified: accounts.personalEmailVerifiedAt,
      accountId: accounts.id,
      inst: institutions.name,
    })
    .from(students)
    .innerJoin(accounts, eq(accounts.studentId, students.id))
    .innerJoin(institutions, eq(institutions.id, students.institutionId))
    .where(eq(students.id, studentId))
    .get();
  const r = markLeft(db, institutionId, studentId, now);
  if (r.ok && row && r.deleteAfter) {
    const cfg = emailConfig();
    for (const to of [row.email, row.verified ? row.personal : null].filter((x): x is string => !!x)) {
      const token = exportLinkToken(db, row.accountId, to, now);
      await sendLogged(
        "student-left",
        studentLeftMessage(to, row.inst, fmt(r.deleteAfter), appLink(cfg, `/export/${token}`)),
      );
    }
  }
  return r;
}

/** The "you've left" email for a student who has just been closed (their institution link is already gone). */
async function sendLeftEmail(studentId: string, institutionId: string, now: Date) {
  const row = db
    .select({
      email: accounts.email,
      personal: accounts.personalEmail,
      verified: accounts.personalEmailVerifiedAt,
      accountId: accounts.id,
      deleteAfter: students.deleteAfter,
    })
    .from(students)
    .innerJoin(accounts, eq(accounts.studentId, students.id))
    .where(eq(students.id, studentId))
    .get();
  const inst = db
    .select({ name: institutions.name })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .get();
  if (!row?.deleteAfter || !inst) return;
  const cfg = emailConfig();
  for (const to of [row.email, row.verified ? row.personal : null].filter((x): x is string => !!x)) {
    const token = exportLinkToken(db, row.accountId, to, now);
    await sendLogged(
      "student-left",
      studentLeftMessage(to, inst.name, fmt(row.deleteAfter), appLink(cfg, `/export/${token}`)),
    );
  }
}

const DAYS_AFTER_GRADUATION = 30;

/** Graduation reminders and "date changed" notes (to the school and verified personal address), then closes official graduates. */
export async function runGraduationSweep(now: Date = new Date()) {
  const cfg = emailConfig();
  for (const n of dueGraduationNotices(db, now)) {
    const row = db
      .select({
        email: accounts.email,
        personal: accounts.personalEmail,
        verified: accounts.personalEmailVerifiedAt,
        accountId: accounts.id,
        inst: institutions.name,
      })
      .from(students)
      .innerJoin(accounts, eq(accounts.studentId, students.id))
      .innerJoin(institutions, eq(institutions.id, students.institutionId))
      .where(eq(students.id, n.studentId))
      .get();
    if (!row) continue;
    const closes = new Date(n.graduatesOn.getTime() + DAYS_AFTER_GRADUATION * 86_400_000);
    for (const to of [row.email, row.verified ? row.personal : null].filter((x): x is string => !!x)) {
      const token = exportLinkToken(db, row.accountId, to, now);
      await sendLogged(
        "graduation-notice",
        graduationNoticeMessage(to, {
          institutionName: row.inst,
          graduatesOn: fmt(n.graduatesOn),
          closesOn: fmt(closes),
          changed: n.kind === "changed",
          exportLink: appLink(cfg, `/export/${token}`),
          settingsLink: appLink(cfg, "/settings"),
        }),
      );
    }
  }
  // Official (Workday) dates only. Closing marks the student as left, so the same "you've left" email goes out.
  for (const g of closeGraduated(db, now)) await sendLeftEmail(g.studentId, g.institutionId, now);
}

/** The Administrator confirms graduates whose date is not official: each is closed and emailed their download link. */
export async function confirmGraduates(institutionId: string, studentIds: string[], now: Date = new Date()) {
  const closed = confirmGraduating(db, institutionId, studentIds, now);
  for (const g of closed) await sendLeftEmail(g.studentId, g.institutionId, now);
  return closed.length;
}

/** A copy of the whole database, taken before anything is deleted for good. */
function backupBeforeDeleting(now: Date): string {
  const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data/backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `before-delete-${now.toISOString().replace(/[:.]/g, "-")}.db`);
  db.$client.prepare("VACUUM INTO ?").run(file);
  return file;
}

/** Hourly: graduation notices and closings, send the day 7, 21 and 28 reminders, and delete what is due (after a database backup). Counts only are logged. */
export async function runLicenseSweep(now: Date = new Date()) {
  await runGraduationSweep(now);
  for (const r of dueReminders(db, now)) await mailPeople(r.institutionId, true, now);
  const pending = db.$client
    .prepare(
      "select (select count(*) from students where delete_after is not null and delete_after <= ?1) + (select count(*) from institutions where status = 'closing' and delete_after is not null and delete_after <= ?1) as n",
    )
    .get(now.getTime()) as { n: number };
  if (!pending.n) return null;
  backupBeforeDeleting(now);
  const removed: string[] = [];
  const counts = deleteDue(db, now, (id) => removed.push(id));
  for (const id of removed) await deleteStudentUploads(id);
  logAdminEvent(db, {
    actorAccountId: null,
    actorName: "license sweep",
    action: `deleted ${counts.students} students, ${counts.staff} staff, closed ${counts.institutions} institutions`,
  });
  return counts;
}

export type { Person };
