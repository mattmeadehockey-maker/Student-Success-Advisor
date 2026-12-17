"use server";

import { staffReadOnly } from "@/shared/auth/guards";
import { revalidatePath } from "next/cache";
import { requireAdministrator, requireAdvisorOf } from "@/shared/auth/guards";
import { db } from "@/shared/db/client";
import { addNote, assignStudent, unassignStudent } from "./assignments";

export type AdvisingResult = { ok: boolean; message: string } | null;
const READ_ONLY = { ok: false, message: "This is read only right now (a support view, or the license is ending)." } as const;
const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

/** An advisor's private note about a student they advise. */
export async function addAdvisorNote(_p: AdvisingResult, fd: FormData): Promise<AdvisingResult> {
  const studentId = text(fd, "studentId");
  const me = await requireAdvisorOf(studentId);
  if (staffReadOnly(me)) return READ_ONLY;
  const r = addNote(db, {
    studentId,
    authorAccountId: me.accountId,
    institutionId: me.institution.id,
    body: text(fd, "body"),
  });
  if (!r.ok) return r;
  revalidatePath(`/advising/students/${studentId}`);
  return { ok: true, message: "Saved." };
}

/** An Administrator sets (or clears, with an empty advisor) a student's advisor. */
export async function setStudentAdvisor(_p: AdvisingResult, fd: FormData): Promise<AdvisingResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const studentId = text(fd, "studentId");
  const advisor = text(fd, "advisorId");
  if (!advisor) {
    unassignStudent(db, studentId);
    revalidatePath("/institution/people");
    return { ok: true, message: "Cleared." };
  }
  const r = assignStudent(db, {
    studentId,
    advisorAccountId: advisor,
    institutionId: me.institution.id,
    by: me.accountId,
  });
  if (!r.ok) return r;
  revalidatePath("/institution/people");
  return { ok: true, message: "Saved." };
}
