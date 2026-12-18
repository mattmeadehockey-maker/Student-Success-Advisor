/**
 * The advisor activity record (feature B, approved 2026-12-17): what advisors and Administrators do in the app, namely
 * questions to the AI about students, tasks given, messages sent and staff approved. It names the person and the student
 * and keeps the text. The advisor reads their own; the institution's primary Administrator reads all. Never the student, and
 * never in the student's export. No Next imports.
 */

import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, advisorActivity } from "@/shared/db/schema";
import { studentsInInstitution } from "./institutions";

export type ActivityKind = (typeof advisorActivity.$inferInsert)["kind"];

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  ai_question: "Asked the AI",
  task: "Gave a task",
  message: "Sent a message",
  approval: "Approved a staff member",
};

const MAX_TEXT = 500;

export function recordActivity(
  db: Db,
  input: { institutionId: string; accountId: string; kind: ActivityKind; studentId?: string | null; text: string },
  now: Date = new Date(),
): void {
  db.insert(advisorActivity)
    .values({
      institutionId: input.institutionId,
      advisorAccountId: input.accountId,
      kind: input.kind,
      aboutStudentId: input.studentId ?? null,
      text: input.text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT),
      createdAt: now,
    })
    .run();
}

export interface ActivityRow {
  id: string;
  kind: ActivityKind;
  who: string;
  student: string | null;
  text: string;
  at: Date;
}

/** Newest first. Pass `accountId` for one person's own record; leave it out for the whole institution (primary Administrator only). */
export function activityFor(
  db: Db,
  institutionId: string,
  opts: { accountId?: string; limit?: number } = {},
): ActivityRow[] {
  const names = new Map(studentsInInstitution(db, institutionId).map((s) => [s.id, s.name]));
  return db
    .select({
      id: advisorActivity.id,
      kind: advisorActivity.kind,
      who: accounts.username,
      studentId: advisorActivity.aboutStudentId,
      text: advisorActivity.text,
      at: advisorActivity.createdAt,
    })
    .from(advisorActivity)
    .leftJoin(accounts, eq(accounts.id, advisorActivity.advisorAccountId))
    .where(
      opts.accountId
        ? and(eq(advisorActivity.institutionId, institutionId), eq(advisorActivity.advisorAccountId, opts.accountId))
        : eq(advisorActivity.institutionId, institutionId),
    )
    .orderBy(desc(advisorActivity.createdAt))
    .limit(opts.limit ?? 200)
    .all()
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      who: r.who ?? "a former staff member",
      student: r.studentId ? (names.get(r.studentId) ?? "a student (on leave or left)") : null,
      text: r.text,
      at: r.at,
    }));
}
