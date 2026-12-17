"use server";

/** Staff actions for announcements and groups. Each starts with a role guard; the audience rules are in announcements.ts. */

import { revalidatePath } from "next/cache";
import { requireAdministrator, requireStaff } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { ANNOUNCEMENT_AUDIENCES } from "@/shared/db/schema";
import { retractAnnouncement, sendAnnouncement, type Audience } from "./announcements";
import { addMember, createGroup, deleteGroup, removeMember, setLiaison } from "./groups";

export type CommResult = { ok: boolean; message: string } | null;
const READ_ONLY = { ok: false, message: "This institution's license is ending, so everything is read only now." } as const;
const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
const refresh = () => {
  revalidatePath("/advising", "layout");
  revalidatePath("/institution", "layout");
};

export async function sendAnnouncementAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireStaff();
  if (me.institution.status === "closing") return READ_ONLY;
  const audience = text(fd, "audience") as Audience;
  if (!ANNOUNCEMENT_AUDIENCES.includes(audience)) return { ok: false, message: "Choose who it goes to." };
  if (!me.staff.advises && me.staff.role !== "administrator") return { ok: false, message: "Not allowed." };
  const r = sendAnnouncement(
    db,
    { accountId: me.accountId, institutionId: me.institution.id, role: me.staff.role },
    {
      audience,
      groupId: text(fd, "groupId") || null,
      studentId: text(fd, "studentId") || null,
      title: text(fd, "title"),
      body: text(fd, "body"),
    },
  );
  if (!r.ok) return r;
  refresh();
  return { ok: true, message: `Sent to ${r.recipients} ${r.recipients === 1 ? "student" : "students"}.` };
}

export async function retractAnnouncementAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireStaff();
  if (me.institution.status === "closing") return READ_ONLY;
  const ok = retractAnnouncement(
    db,
    me.institution.id,
    me.accountId,
    me.staff.role === "administrator",
    text(fd, "id"),
  );
  refresh();
  return ok
    ? { ok: true, message: "Retracted. Students no longer see it." }
    : { ok: false, message: "Couldn't retract that." };
}

export async function createGroupAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireAdministrator();
  if (me.institution.status === "closing") return READ_ONLY;
  const r = createGroup(db, me.institution.id, text(fd, "name"), text(fd, "liaison") || null);
  if (!r.ok) return r;
  refresh();
  return { ok: true, message: "Group made." };
}

export async function setLiaisonAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireAdministrator();
  if (me.institution.status === "closing") return READ_ONLY;
  const r = setLiaison(db, me.institution.id, text(fd, "groupId"), text(fd, "liaison") || null);
  if (!r.ok) return r;
  refresh();
  return { ok: true, message: "Saved." };
}

export async function addGroupMemberAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireAdministrator();
  if (me.institution.status === "closing") return READ_ONLY;
  const r = addMember(db, me.institution.id, text(fd, "groupId"), text(fd, "studentId"));
  if (!r.ok) return r;
  refresh();
  return { ok: true, message: "Added." };
}

export async function removeGroupMemberAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireAdministrator();
  if (me.institution.status === "closing") return READ_ONLY;
  removeMember(db, me.institution.id, text(fd, "groupId"), text(fd, "studentId"));
  refresh();
  return { ok: true, message: "Removed." };
}

export async function deleteGroupAction(_p: CommResult, fd: FormData): Promise<CommResult> {
  const me = await requireAdministrator();
  if (me.institution.status === "closing") return READ_ONLY;
  deleteGroup(db, me.institution.id, text(fd, "groupId"));
  refresh();
  return { ok: true, message: "Group deleted." };
}
