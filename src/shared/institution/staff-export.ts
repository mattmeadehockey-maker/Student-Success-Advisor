/** What an advisor or an Administrator downloads when a license ends (restructure plan 7.10). No Next imports. */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  accounts,
  advisorAssignmentHistory,
  advisorAssignments,
  advisorNotes,
  announcements,
  institutionStaff,
  students,
} from "@/shared/db/schema";
import type { ExportFile } from "@/shared/data/export";

const json = (name: string, rows: unknown): ExportFile => ({
  name,
  data: Buffer.from(`${JSON.stringify(rows, null, 2)}\n`),
});

/**
 * Advisors get their account details and the announcements they sent. The primary Administrator also gets the institution's
 * records: the roster, assignments and their history, all advisor notes and every announcement. A co-Administrator gets
 * the same as an advisor.
 */
export function staffExportFiles(db: Db, accountId: string): ExportFile[] {
  const acc = db
    .select({ username: accounts.username, email: accounts.email, createdAt: accounts.createdAt })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get();
  const staff = db.select().from(institutionStaff).where(eq(institutionStaff.accountId, accountId)).get();
  if (!acc || !staff) return [];
  const files = [
    json("account.json", { ...acc, role: staff.role, title: staff.title }),
    json(
      "announcements-you-sent.json",
      db.select().from(announcements).where(eq(announcements.authorAccountId, accountId)).all(),
    ),
  ];
  if (staff.role === "administrator" && staff.isPrimary) {
    const id = staff.institutionId;
    files.push(
      json(
        "roster.json",
        db
          .select({ id: students.id, name: students.name, email: accounts.email })
          .from(students)
          .leftJoin(accounts, eq(accounts.studentId, students.id))
          .where(eq(students.institutionId, id))
          .all(),
      ),
      json(
        "assignments.json",
        db.select().from(advisorAssignments).where(eq(advisorAssignments.institutionId, id)).all(),
      ),
      json(
        "assignment-history.json",
        db.select().from(advisorAssignmentHistory).where(eq(advisorAssignmentHistory.institutionId, id)).all(),
      ),
      json("advisor-notes.json", db.select().from(advisorNotes).where(eq(advisorNotes.institutionId, id)).all()),
      json("all-announcements.json", db.select().from(announcements).where(eq(announcements.institutionId, id)).all()),
    );
  }
  return files;
}
