"use server";

/**
 * What an admin can do about customer institutions (Owner → Institutions): make one, make invite codes that put students under
 * it, name its advisors, and switch its advisor view on once the data agreement is signed. Each action checks admin
 * rights itself and is logged.
 */

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/shared/auth/admin";
import { findAccountByLogin } from "@/shared/auth/accounts";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { createInvite, MAX_INVITE_DAYS } from "@/shared/auth/invites";
import { db } from "@/shared/db/client";
import { institutions } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { addAdvisor, removeAdvisor, setAdvisorView } from "./advisor";
import { verifyGeminiKey } from "@/shared/gemini/verify";
import { getSecretKey } from "@/shared/secrets/key";
import { setSeatLimit } from "./capacity";
import { removeInstitutionConnection, saveInstitutionConnection, setConnectionStatus } from "./connections";
import { saveEventNotification } from "@/features/notifications/store";
import { moveStudentToInstitution, removeStudentFromInstitution } from "./membership";
import { createInstitution, endInstitutionLicense, listInstitutions } from "./institutions";

export type InstitutionResult = { ok: boolean; message: string; secret?: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

async function adminAndInstitution(formData: FormData) {
  const admin = await requireAdmin();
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
  const admin = await requireAdmin();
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
  if (on && institution.status === "ended") return { ok: false, message: "This institution's license has ended." };
  setAdvisorView(db, institution.id, on);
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

export async function adminAddAdvisor(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  const account = findAccountByLogin(db, text(formData, "login").trim());
  if (!account) return { ok: false, message: "No account has that username or email. They need to sign up first." };
  addAdvisor(db, institution.id, account.id);
  log(admin, "made an advisor", `${account.username} → ${institution.name}`);
  return done(`${account.username} is now an advisor for ${institution.name}.`);
}

export async function adminRemoveAdvisor(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const admin = await requireAdmin();
  removeAdvisor(db, text(formData, "accountId"));
  log(admin, "removed an advisor");
  return done("Removed.");
}

/** Ends an institution's license: students become individuals, the advisor view goes off. Needs the institution's name typed. */
export async function adminEndLicense(_prev: InstitutionResult, formData: FormData): Promise<InstitutionResult> {
  const { admin, institution } = await adminAndInstitution(formData);
  if (!institution) return { ok: false, message: "That institution no longer exists." };
  if (text(formData, "confirm").trim().toLowerCase() !== institution.name.toLowerCase())
    return { ok: false, message: "Type the institution's name to confirm." };
  endInstitutionLicense(db, institution.id);
  log(admin, "ended an institution license", institution.name);
  return done("License ended. Its students keep their accounts as individuals.");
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
  const admin = await requireAdmin();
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
  const admin = await requireAdmin();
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
