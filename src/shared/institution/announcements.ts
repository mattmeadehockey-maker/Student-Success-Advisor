/**
 * Announcements from advisors and Administrators, and what students share with their advisor (restructure plan 5.5, 7.5,
 * 7.6, decisions D11 and D20). Recipients are fixed when an announcement is sent, and read state is the student's own:
 * no function here returns it to staff. No Next imports.
 */

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import {
  announcementRecipients,
  announcements,
  institutionStaff,
  journalEntries,
  sharedItems,
} from "@/shared/db/schema";
import { assignedStudentIds } from "./assignments";
import { recordActivity } from "./activity";
import { groupMemberIds, isLiaison } from "./groups";
import { studentsInInstitution } from "./institutions";

export const MAX_ANNOUNCEMENT = 1000;

export type Audience = "my_students" | "my_students_in_group" | "one_student" | "institution" | "institution_group";
export type SendResult = { ok: true; recipients: number } | { ok: false; message: string };

interface Sender {
  accountId: string;
  institutionId: string;
  role: "advisor" | "administrator";
}

/** The students an announcement would reach, or an error. Advisors reach only their own students (and a group they liaise). */
export function resolveRecipients(
  db: Db,
  sender: Sender,
  audience: Audience,
  opts: { groupId?: string | null; studentId?: string | null },
): { ok: true; ids: string[] } | { ok: false; message: string } {
  const inInstitution = new Set(studentsInInstitution(db, sender.institutionId).map((s) => s.id));
  const admin = sender.role === "administrator";
  const mine = assignedStudentIds(db, sender.accountId).filter((id) => inInstitution.has(id));
  const group = () => (opts.groupId ? groupMemberIds(db, opts.groupId).filter((id) => inInstitution.has(id)) : []);
  switch (audience) {
    case "my_students":
      return { ok: true, ids: mine };
    case "my_students_in_group": {
      const inGroup = new Set(group());
      return { ok: true, ids: mine.filter((id) => inGroup.has(id)) };
    }
    case "one_student":
      return opts.studentId && mine.includes(opts.studentId)
        ? { ok: true, ids: [opts.studentId] }
        : { ok: false, message: "You can only write to your own students." };
    case "institution":
      return admin
        ? { ok: true, ids: [...inInstitution] }
        : { ok: false, message: "Only an Administrator can write to everyone." };
    case "institution_group":
      if (!opts.groupId) return { ok: false, message: "Choose a group." };
      return admin || isLiaison(db, sender.accountId, opts.groupId)
        ? { ok: true, ids: group() }
        : { ok: false, message: "Only an Administrator or the group's liaison can write to the whole group." };
  }
}

export function sendAnnouncement(
  db: Db,
  sender: Sender,
  input: { audience: Audience; groupId?: string | null; studentId?: string | null; title?: string; body: string },
  now: Date = new Date(),
): SendResult {
  const body = input.body.replace(/\r/g, "").trim();
  if (!body) return { ok: false, message: "Write a message first." };
  if (body.length > MAX_ANNOUNCEMENT) return { ok: false, message: `Keep it under ${MAX_ANNOUNCEMENT} characters.` };
  const who = resolveRecipients(db, sender, input.audience, input);
  if (!who.ok) return who;
  if (who.ids.length === 0) return { ok: false, message: "That would reach no students." };
  return db.transaction((tx) => {
    const t = tx as unknown as Db;
    const id = t
      .insert(announcements)
      .values({
        institutionId: sender.institutionId,
        authorAccountId: sender.accountId,
        audience: input.audience,
        groupId: input.groupId ?? null,
        studentId: input.studentId ?? null,
        title: input.title?.trim().slice(0, 100) || null,
        body,
        createdAt: now,
      })
      .returning({ id: announcements.id })
      .get().id;
    t.insert(announcementRecipients)
      .values(who.ids.map((studentId) => ({ announcementId: id, studentId })))
      .run();
    recordActivity(
      t,
      {
        institutionId: sender.institutionId,
        accountId: sender.accountId,
        kind: "message",
        studentId: input.audience === "one_student" ? input.studentId : null,
        text: `To ${who.ids.length} student${who.ids.length === 1 ? "" : "s"}: ${body}`,
      },
      now,
    );
    return { ok: true, recipients: who.ids.length } as const;
  });
}

/** Takes a message back: students stop seeing it. Its author, or an Administrator of the institution, may. */
export function retractAnnouncement(
  db: Db,
  institutionId: string,
  accountId: string,
  isAdministrator: boolean,
  id: string,
  now = new Date(),
): boolean {
  const row = db
    .select()
    .from(announcements)
    .where(and(eq(announcements.id, id), eq(announcements.institutionId, institutionId)))
    .get();
  if (!row || row.retractedAt || (row.authorAccountId !== accountId && !isAdministrator)) return false;
  db.update(announcements).set({ retractedAt: now }).where(eq(announcements.id, id)).run();
  return true;
}

/** What this person sent, newest first, with how many students it reached. No read state. */
export function sentBy(db: Db, institutionId: string, accountId: string, all = false) {
  const rows = db
    .select()
    .from(announcements)
    .where(
      and(
        eq(announcements.institutionId, institutionId),
        all ? undefined : eq(announcements.authorAccountId, accountId),
      ),
    )
    .orderBy(desc(announcements.createdAt))
    .limit(100)
    .all();
  if (rows.length === 0) return [];
  const counts = new Map<string, number>();
  for (const r of db
    .select({ a: announcementRecipients.announcementId })
    .from(announcementRecipients)
    .where(
      inArray(
        announcementRecipients.announcementId,
        rows.map((r) => r.id),
      ),
    )
    .all())
    counts.set(r.a, (counts.get(r.a) ?? 0) + 1);
  return rows.map((r) => ({ ...r, recipients: counts.get(r.id) ?? 0 }));
}

export interface StudentAnnouncement {
  id: string;
  title: string | null;
  body: string;
  createdAt: Date;
  unread: boolean;
  from: string;
}

/** A student's announcements, newest first (retracted ones are gone). */
export function announcementsFor(db: Db, studentId: string): StudentAnnouncement[] {
  return db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      createdAt: announcements.createdAt,
      readAt: announcementRecipients.readAt,
      from: institutionStaff.title,
    })
    .from(announcementRecipients)
    .innerJoin(announcements, eq(announcements.id, announcementRecipients.announcementId))
    .leftJoin(institutionStaff, eq(institutionStaff.accountId, announcements.authorAccountId))
    .where(and(eq(announcementRecipients.studentId, studentId), isNull(announcements.retractedAt)))
    .orderBy(desc(announcements.createdAt))
    .all()
    .map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      createdAt: r.createdAt,
      unread: !r.readAt,
      from: r.from ?? "Your advising office",
    }));
}

export function markAnnouncementRead(db: Db, studentId: string, id: string, now = new Date()): void {
  db.update(announcementRecipients)
    .set({ readAt: now })
    .where(
      and(
        eq(announcementRecipients.studentId, studentId),
        eq(announcementRecipients.announcementId, id),
        isNull(announcementRecipients.readAt),
      ),
    )
    .run();
}

// ---- Sharing with the advisor ------------------------------------------------------------------------------------

export type ShareKind = "brief" | "note" | "journal_entry";

/** Shares a copy. `journal_entry` reads the student's own entry (so no one can share another student's). */
export function shareWithAdvisor(
  db: Db,
  studentId: string,
  input: { kind: ShareKind; title?: string; body?: string; sourceId?: string },
  now = new Date(),
): { ok: true; id: string } | { ok: false; message: string } {
  let title = input.title?.trim().slice(0, 100) ?? "";
  let body = input.body?.replace(/\r/g, "").trim() ?? "";
  if (input.kind === "journal_entry") {
    const e = db
      .select()
      .from(journalEntries)
      .where(and(eq(journalEntries.id, input.sourceId ?? ""), eq(journalEntries.studentId, studentId)))
      .get();
    if (!e) return { ok: false, message: "That entry no longer exists." };
    body = e.note;
    title = `Journal: ${e.tag}`;
  }
  if (!body) return { ok: false, message: "There is nothing to share." };
  if (!title) title = input.kind === "brief" ? "Meeting brief" : "A note from the student";
  const id = db
    .insert(sharedItems)
    .values({
      studentId,
      kind: input.kind,
      title,
      body: body.slice(0, 20000),
      sourceId: input.sourceId ?? null,
      sharedAt: now,
    })
    .returning({ id: sharedItems.id })
    .get().id;
  return { ok: true, id };
}

export function withdrawShared(db: Db, studentId: string, id: string, now = new Date()): boolean {
  return !!db
    .update(sharedItems)
    .set({ withdrawnAt: now })
    .where(and(eq(sharedItems.id, id), eq(sharedItems.studentId, studentId), isNull(sharedItems.withdrawnAt)))
    .returning({ id: sharedItems.id })
    .get();
}

/** Items still shared, newest first. The advisor page calls this only after `requireAdvisorOf`; the student sees the same list. */
export const sharedItemsFor = (db: Db, studentId: string) =>
  db
    .select()
    .from(sharedItems)
    .where(and(eq(sharedItems.studentId, studentId), isNull(sharedItems.withdrawnAt)))
    .orderBy(desc(sharedItems.sharedAt))
    .all();
