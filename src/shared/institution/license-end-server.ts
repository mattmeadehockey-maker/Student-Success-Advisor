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
import { licenseEndingMessage, studentLeftMessage } from "@/shared/email/templates";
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

/** A copy of the whole database, taken before anything is deleted for good. */
function backupBeforeDeleting(now: Date): string {
  const dir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), "data/backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `before-delete-${now.toISOString().replace(/[:.]/g, "-")}.db`);
  db.$client.prepare("VACUUM INTO ?").run(file);
  return file;
}

/** Hourly: send the day 7, 21 and 28 reminders, and delete what is due (after a database backup). Counts only are logged. */
export async function runLicenseSweep(now: Date = new Date()) {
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
