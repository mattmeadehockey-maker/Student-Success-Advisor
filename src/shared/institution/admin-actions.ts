"use server";

/**
 * What an admin can do about customer institutions (Owner → Institutions): make one, make invite codes that put students under
 * it, name its advisors, and switch its advisor view on once the data agreement is signed. Each action checks admin
 * rights itself and is logged.
 */

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/shared/auth/admin";
import { createStaffAccount, findAccountByEmail, freeUsername } from "@/shared/auth/accounts";
import { hashPassword } from "@/shared/auth/password";
import { usernameFromEmail } from "@/shared/auth/validate";
import { randomBytes } from "node:crypto";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { createInvite, MAX_INVITE_DAYS } from "@/shared/auth/invites";
import { db } from "@/shared/db/client";
import { institutions } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { setAdvisorView } from "./advisor";
import { addStaff, listStaff, removeStaff } from "./staff";
import { verifyGeminiKey } from "@/shared/gemini/verify";
import { getSecretKey } from "@/shared/secrets/key";
import { setSeatLimit } from "./capacity";
import { removeInstitutionConnection, saveInstitutionConnection, setConnectionStatus } from "./connections";
import { saveEventNotification } from "@/features/notifications/store";
import { moveStudentToInstitution, removeStudentFromInstitution } from "./membership";
import { beginClosing } from "./license-end-server";
import { createInstitution, listInstitutions } from "./institutions";
import { approveRequest, createAdministratorInvite, declineRequest } from "./requests";
import { sendLogged } from "@/shared/auth/mailer";
import { appLink, emailConfig } from "@/shared/email/config";
import { administratorInviteMessage } from "@/shared/email/templates";

export type InstitutionResult = { ok: boolean; message: string; secret?: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

async function adminAndInstitution(formData: FormData) {
  const admin = await requireOwner();
  const institution = listInstitutions(db).find((s) => s.id === text(formData, "institutionId"));
  return { admin, institution };
}

const log = (admin: { accountId: string; username: string }, action: string, target?: string) =>
  logAdminEvent(db, { actorAccountId: admin.accountId, actorName: admin.username, action, target });

const done = (message: string, secret?: string): InstitutionResult => {
  revalidatePath("/owner/institutions");
  return { ok: true, message, secret };
};

export async function adminCreateInstitution(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const made = createInstitution(db, text(formData, "name"));
  if (!made) return { ok: false, message: "Give the institution a name that is not already in the list." };
  log(admin, "made institution", made.name);
  return done(`Added ${made.name}.`);
}

/** Turns the advisor view on or off. On needs the box ticked: the data agreement is signed. */
export async function adminSetAdvisorView(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const on = text(formData, "on") === "yes";
  if (on && text(formData, "agreement") !== "yes")
    return { ok: false, message: "Tick the box: the data agreement with the institution is signed." };
  if (on && institution.status !== "pilot" && institution.status !== "licensed") return { ok: false, message: "This institution's license has ended." };
  setAdvisorView(db, institution.id, on, admin.accountId);
  log(admin, on ? "turned the advisor view on" : "turned the advisor view off", institution.name);
  return done(on ? "The advisor view is on for this institution." : "The advisor view is off.");
}

export async function adminCreateInstitutionInvite(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  if (institution.status === "ended") return { ok: false, message: "This institution's license has ended." };
  const label = text(formData, "label").trim() || `${institution.name} student`;
  const days = Number(text(formData, "days") || 30);
  if (!Number.isInteger(days) || days < 1 || days > MAX_INVITE_DAYS)
    return { ok: false, message: `Days must be a whole number from 1 to ${MAX_INVITE_DAYS}.` };
  const { code, expiresAt } = createInvite(db, { label, days, institutionId: institution.id });
  log(admin, "made institution invite", `${institution.name}: ${label}`);
  return done(
    `Invite for ${institution.name}, good until ${expiresAt.toLocaleDateString("en-US")}. One use. Shown only now:`,
    code,
  );
}

/**
 * Adds a staff member (an Advisor, or an Administrator) to an institution: makes a staff account for the email, with a
 * one-time password shown only now (the person must change it at first sign-in). Staff have no student record, so an
 * email that already belongs to a student account is refused. Until the invite flow and approval arrive (Phases 3 and 4),
 * this is how the Owner adds staff.
 */
export async function adminAddAdvisor(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const email = text(formData, "email").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: "Enter a valid email address." };
  const role = text(formData, "role") === "administrator" ? "administrator" : "advisor";
  if (findAccountByEmail(db, email))
    return { ok: false, message: "An account with that email already exists. Staff need an email of their own." };
  const password = randomBytes(9).toString("base64url");
  const made = createStaffAccount(db, {
    username: freeUsername(db, usernameFromEmail(email)),
    email,
    passwordHash: await hashPassword(password),
    mustChangePassword: true,
    verified: true,
  });
  if (!made.ok) return { ok: false, message: made.message };
  const primary = role === "administrator" && listStaff(db, institution.id, "administrator").every((s) => !s.isPrimary);
  const added = addStaff(db, {
    institutionId: institution.id,
    accountId: made.accountId,
    role,
    primary,
    advises: role === "advisor",
  });
  if (!added.ok) return { ok: false, message: added.message };
  log(admin, `made ${role === "advisor" ? "an advisor" : "an administrator"}`, `${email} → ${institution.name}`);
  return done(
    `${email} is now ${role === "advisor" ? "an advisor" : "an administrator"} for ${institution.name}. Their one-time password, shown only now:`,
    password,
  );
}

export async function adminRemoveAdvisor(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const admin = await requireOwner();
  removeStaff(db, text(formData, "accountId"));
  log(admin, "removed a staff member");
  return done("Removed.");
}

/** Starts ending an institution's license (30 days, then everything is deleted). Needs the institution's name typed. */
export async function adminEndLicense(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  if (text(formData, "confirm").trim().toLowerCase() !== institution.name.toLowerCase())
    return { ok: false, message: "Type the institution's name to confirm." };
  const r = await beginClosing(institution.id);
  if (!r.ok) return { ok: false, message: r.message };
  log(admin, "started ending an institution license", institution.name);
  revalidatePath("/owner/institutions");
  return done(
    `License ending. Everyone at ${institution.name} was emailed a download link. All its accounts and data are deleted on ${r.deleteAfter.toLocaleDateString("en-US")}.`,
  );
}

/** Seat limit and email domains for an institution. A blank limit means no limit. */
export async function adminSetCapacity(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const raw = text(formData, "seatLimit").trim();
  const limit = raw === "" ? null : Number(raw);
  if (limit !== null && !Number.isFinite(limit)) return { ok: false, message: "The seat limit must be a number." };
  const domains = text(formData, "emailDomains")
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((d) => d.replace(/^@/, ""))
    .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))
    .join(", ");
  setSeatLimit(db, institution.id, limit);
  db.update(institutions)
    .set({ emailDomains: domains || null })
    .where(eq(institutions.id, institution.id))
    .run();
  log(admin, "set institution capacity", institution.name);
  return done("Saved.");
}

/** Saves the institution's own Gemini key after Google confirms it works, and sets the per-student monthly allowance. */
export async function adminSetInstitutionAiKey(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const capRaw = text(formData, "monthlyCap").trim();
  const cap = capRaw === "" ? null : Math.floor(Number(capRaw));
  if (cap !== null && (!Number.isFinite(cap) || cap < 1 || cap > 100000))
    return { ok: false, message: "The monthly allowance must be a whole number from 1 to 100000." };
  db.update(institutions).set({ aiMonthlyCapPerStudent: cap }).where(eq(institutions.id, institution.id)).run();
  const key = text(formData, "apiKey").trim();
  if (!key) return done("Allowance saved. The key was left as it is.");
  const live = await verifyGeminiKey(key);
  if (!live.ok) return { ok: false, message: live.message };
  saveInstitutionConnection(db, institution.id, "gemini", { secret: key }, getSecretKey());
  setConnectionStatus(db, institution.id, "gemini", "ok");
  log(admin, "saved the institution AI key", institution.name);
  return done("The institution's key works and is now used for its students.");
}

export async function adminRemoveInstitutionAiKey(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  removeInstitutionConnection(db, institution.id, "gemini");
  log(admin, "removed the institution AI key", institution.name);
  return done("Removed. Students fall back to their own key or the site's.");
}

export async function adminRemoveSso(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  removeInstitutionConnection(db, institution.id, "sso");
  log(admin, "removed the school sign-in settings", institution.name);
  return done("Removed. Students can still join with an invite code.");
}

/**
 * Moves an individual student into an institution (the owner does this for students who signed up on their own). The
 * student gets a notice that the institution's advising office can now see summaries and alerts, because their data
 * visibility changes without them acting.
 */
export async function adminMoveStudentToInstitution(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const studentId = text(formData, "studentId");
  const moved = moveStudentToInstitution(db, studentId, text(formData, "institutionId"));
  if (!moved.ok) return { ok: false, message: moved.message };
  const now = new Date();
  saveEventNotification(
    db,
    studentId,
    {
      key: `school:joined:${text(formData, "institutionId")}:${now.getTime()}`,
      kind: "school",
      title: `You are now part of ${moved.institutionName}`,
      body: `${moved.institutionName}'s advising office can see summaries and alerts about your grades, never your chats or journal. See Settings, Privacy for what is shared.`,
      href: "/settings/privacy",
    },
    now,
  );
  log(admin, "moved a student into an institution", `${studentId} → ${moved.institutionName}`);
  revalidatePath("/owner", "layout");
  return { ok: true, message: `Moved into ${moved.institutionName}.` };
}

/** Takes a student out of their institution; they stay as an individual with their account. */
export async function adminRemoveStudentFromInstitution(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const studentId = text(formData, "studentId");
  const left = removeStudentFromInstitution(db, studentId);
  if (!left) return { ok: false, message: "They are not in an institution." };
  const now = new Date();
  saveEventNotification(
    db,
    studentId,
    {
      key: `school:left:${now.getTime()}`,
      kind: "school",
      title: `You are no longer part of ${left}`,
      body: "Its advising office can no longer see anything about you.",
      href: "/settings/privacy",
    },
    now,
  );
  log(admin, "removed a student from an institution", `${studentId} ← ${left}`);
  revalidatePath("/owner", "layout");
  return { ok: true, message: `Removed from ${left}.` };
}

/** Requests: approve one (makes the institution as a free pilot). */
export async function ownerApproveRequest(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const seats = Number(text(formData, "seats"));
  const result = approveRequest(db, text(formData, "requestId"), {
    seatLimit: Number.isInteger(seats) && seats > 0 ? seats : undefined,
  });
  if (!result.ok) return { ok: false, message: result.message };
  log(admin, "approved an institution request");
  revalidatePath("/owner/requests");
  return done("Approved. The institution is made. Now invite its primary Administrator below.");
}

export async function ownerDeclineRequest(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const result = declineRequest(db, text(formData, "requestId"), text(formData, "note"));
  if (!result.ok) return { ok: false, message: result.message };
  log(admin, "declined an institution request");
  revalidatePath("/owner/requests");
  return done("Declined.");
}

/** Emails a 14-day, one-use link that makes the institution's primary Administrator (or a co-Administrator). */
export async function ownerInviteAdministrator(
  _prev: InstitutionResult,
  formData: FormData,
): Promise<InstitutionResult> {
  const admin = await requireOwner();
  const institution = listInstitutions(db).find((s) => s.id === text(formData, "institutionId"));
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const email = text(formData, "email").trim().toLowerCase();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))
    return { ok: false, message: "Enter a valid email address." };
  const { code } = createAdministratorInvite(db, {
    institutionId: institution.id,
    email,
    primary: text(formData, "primary") !== "no",
  });
  const link = appLink(emailConfig(), "/join/administrator", { code });
  const sent = await sendLogged("admin-invite", administratorInviteMessage(email, institution.name, link));
  log(admin, "invited an Administrator", `${email} → ${institution.name}`);
  return sent.ok
    ? done(
        `Invite emailed to ${email}. It works once and expires in 14 days. Link, in case the email doesn't arrive:`,
        link,
      )
    : done(
        `The email could not be sent (${sent.message}). Give them this link yourself. It works once and expires in 14 days:`,
        link,
      );
}
