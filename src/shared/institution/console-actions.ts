"use server";

/** What an institution's Administrator can do in their console. Every action starts with requireAdministrator. */

import { staffReadOnly } from "@/shared/auth/guards";
import { revalidatePath } from "next/cache";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { requireAdministrator, type StaffContext } from "@/shared/auth/guards";
import { createInvite } from "@/shared/auth/invites";
import { sendLogged } from "@/shared/auth/mailer";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import { administratorInviteMessage, seatRequestMessage } from "@/shared/email/templates";
import { verifyGeminiKey } from "@/shared/gemini/verify";
import { pilotRecipients } from "@/shared/pilot/request";
import { getSecretKey } from "@/shared/secrets/key";
import { eq } from "drizzle-orm";
import { institutions } from "@/shared/db/schema";
import { approveStaff, declineStaff } from "./advisor-join";
import { capacityOf } from "./capacity";
import {
  connectionInfo,
  connectionSecret,
  removeInstitutionConnection,
  saveInstitutionConnection,
  setConnectionStatus,
} from "./connections";
import { listInstitutionStudents } from "./console-data";
import { notifyAdvisorApproved } from "./notify";
import { removeStudentFromInstitution } from "./membership";
import { createAdministratorInvite } from "./requests";
import { confirmGraduates, leaveStudent } from "./license-end-server";
import { setGraduationDate } from "./graduation";
import { setOnLeave } from "./license-end";
import { removeStaff, staffRow } from "./staff";

export type ConsoleResult = { ok: boolean; message: string; secret?: string } | null;

const READ_ONLY = {
  ok: false,
  message: "This is read only right now (a support view, or the license is ending).",
} as const;
const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");
const log = (me: StaffContext, action: string, target?: string) =>
  logAdminEvent(db, {
    actorAccountId: me.accountId,
    actorName: me.username,
    action,
    target: target ?? me.institution.name,
  });
const ok = (message: string, secret?: string): ConsoleResult => ({ ok: true, message, secret });
const no = (message: string): ConsoleResult => ({ ok: false, message });
const refresh = () => revalidatePath("/institution", "layout");

export async function approveAdvisor(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const r = approveStaff(db, me.institution.id, text(fd, "accountId"), me.accountId);
  if (!r.ok) return no(r.message);
  await notifyAdvisorApproved(me.institution.id, r.email);
  log(me, "approved an advisor", `${r.email} at ${me.institution.name}`);
  refresh();
  return ok(`Approved. ${r.email} was emailed.`);
}

export async function declineAdvisor(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const r = declineStaff(db, me.institution.id, text(fd, "accountId"));
  if (!r.ok) return no(r.message);
  log(me, "declined an advisor", `${r.email} at ${me.institution.name}`);
  refresh();
  return ok("Declined.");
}

/** Takes an advisor or co-Administrator off the institution. The primary Administrator and yourself stay. */
export async function removeStaffMember(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const id = text(fd, "accountId");
  const row = staffRow(db, id);
  if (!row || row.institutionId !== me.institution.id) return no("That person isn't on your staff.");
  if (id === me.accountId) return no("You can't remove yourself.");
  if (row.isPrimary) return no("The primary Administrator can only be changed by us.");
  if (row.role === "administrator" && !me.staff.isPrimary)
    return no("Only the primary Administrator removes Administrators.");
  removeStaff(db, id);
  log(me, "removed a staff member", me.institution.name);
  refresh();
  return ok("Removed.");
}

/** The primary Administrator invites a co-Administrator by email. */
export async function inviteCoAdministrator(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  if (!me.staff.isPrimary) return no("Only the primary Administrator invites Administrators.");
  const email = text(fd, "email").trim().toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) return no("Enter a valid email address.");
  const { code } = createAdministratorInvite(db, { institutionId: me.institution.id, email, primary: false });
  const link = appLink(emailConfig(), "/join/administrator", { code });
  const sent = await sendLogged("admin-invite", administratorInviteMessage(email, me.institution.name, link));
  log(me, "invited an Administrator", email);
  return sent.ok
    ? ok(`Invite emailed to ${email}. It works once for 14 days.`)
    : ok("The email could not be sent. Give them this link (14 days, one use):", link);
}

/** A one-use code for a student to join this institution. */
export async function makeStudentInvite(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const days = Math.min(Math.max(Math.floor(Number(text(fd, "days") || 30)), 1), 90);
  const { code, expiresAt } = createInvite(db, {
    label: `${me.institution.name} student`,
    days,
    institutionId: me.institution.id,
  });
  log(me, "made a student invite code");
  return ok(`Good until ${expiresAt.toLocaleDateString("en-US")}. One use. Shown only now:`, code);
}

export async function removeStudent(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const id = text(fd, "studentId");
  const students = listInstitutionStudents(db, me.institution.id);
  if (!students.some((s) => s.id === id)) return no("That student isn't in your institution.");
  removeStudentFromInstitution(db, id);
  log(me, "removed a student from the institution");
  refresh();
  return ok("Removed. The seat is free.");
}

export async function requestMoreSeats(): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const cap = capacityOf(db, me.institution.id);
  const link = appLink(emailConfig(), "/owner/institutions");
  for (const to of pilotRecipients(db))
    await sendLogged("seat-request", seatRequestMessage(to, me.institution.name, cap.used, cap.limit, link));
  log(me, "asked for more seats");
  return ok("We'll be in touch. Your request was sent.");
}

/** The AI key: saved only after Google accepts it and the paid-plan box is ticked. The key can never be read back. */
export async function saveAiSettings(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const raw = text(fd, "monthlyCap").trim();
  const cap = raw === "" ? null : Math.floor(Number(raw));
  if (cap !== null && (!Number.isFinite(cap) || cap < 1 || cap > 100000))
    return no("The monthly limit must be a whole number from 1 to 100000.");
  db.update(institutions).set({ aiMonthlyCapPerStudent: cap }).where(eq(institutions.id, me.institution.id)).run();
  const key = text(fd, "apiKey").trim();
  if (!key) {
    refresh();
    return ok("Saved. The key was left as it is.");
  }
  if (text(fd, "paid") !== "yes") return no("Tick the box: this key is on a paid Google plan (billing turned on).");
  const live = await verifyGeminiKey(key);
  if (!live.ok) return no(live.message);
  saveInstitutionConnection(db, me.institution.id, "gemini", { secret: key }, getSecretKey());
  setConnectionStatus(db, me.institution.id, "gemini", "ok");
  log(me, "saved the institution AI key");
  refresh();
  return ok("Your key works. The Advisor is on for your students.");
}

/** Sends one tiny request to Google with the stored key. */
export async function testAiKey(): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const secret = connectionInfo(db, me.institution.id, "gemini")?.secretSet
    ? connectionSecret(db, me.institution.id, "gemini", getSecretKey())
    : null;
  if (!secret) return no("There is no key to test.");
  const live = await verifyGeminiKey(secret);
  setConnectionStatus(db, me.institution.id, "gemini", live.ok ? "ok" : "failed");
  refresh();
  return live.ok ? ok("The key works.") : no(live.message);
}

export async function removeAiKey(): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  removeInstitutionConnection(db, me.institution.id, "gemini");
  log(me, "removed the institution AI key");
  refresh();
  return ok("Removed. The Advisor is off for your students until you add a key.");
}

/** The student has left (withdrew, transferred): the seat is freed now and the account closes after 30 days. */
export async function markStudentLeft(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const r = await leaveStudent(me.institution.id, text(fd, "studentId"));
  if (!r.ok) return no(r.message);
  log(me, "marked a student as left");
  refresh();
  return ok("Marked as left. They were emailed a download link and the account closes in 30 days.");
}

/** The Administrator types a student's graduation date (blank clears it). It starts reminders; closing still needs Confirm. */
export async function setStudentGraduation(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const raw = text(fd, "date").trim();
  if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return no("Enter the date as year-month-day.");
  const r = setGraduationDate(
    db,
    me.institution.id,
    text(fd, "studentId"),
    raw ? new Date(`${raw}T00:00:00Z`) : null,
    "administrator",
  );
  if (!r.ok) return no(r.message);
  log(me, raw ? "set a student's graduation date" : "cleared a student's graduation date");
  refresh();
  return ok(raw ? "Saved. They get a reminder 30 days before." : "Cleared.");
}

/** Closes graduates whose date has passed and is not from the institution's records. One id, or several separated by commas. */
export async function confirmGraduating(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const ids = text(fd, "studentId").split(",").filter(Boolean);
  const n = await confirmGraduates(me.institution.id, ids);
  if (n === 0) return no("No one was closed. Their graduation date may not have passed yet.");
  log(me, `confirmed ${n} graduating student${n === 1 ? "" : "s"}`);
  refresh();
  return ok(`Closed ${n}. Each was emailed a download link and the account closes in 30 days.`);
}

/** Leave of absence: the seat is freed and the student leaves the staff view. Their data is kept. */
export async function setStudentLeave(_p: ConsoleResult, fd: FormData): Promise<ConsoleResult> {
  const me = await requireAdministrator();
  if (staffReadOnly(me)) return READ_ONLY;
  const on = text(fd, "on") === "yes";
  const r = setOnLeave(db, me.institution.id, text(fd, "studentId"), on);
  if (!r.ok) return no(r.message);
  log(me, on ? "marked a student on leave" : "marked a student returned");
  refresh();
  return ok(on ? "On leave." : "Returned.");
}
