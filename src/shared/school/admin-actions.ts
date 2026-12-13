"use server";

/**
 * What an admin can do about customer schools (Admin → Schools): make one, make invite codes that put students under
 * it, name its advisors, and switch its advisor view on once the data agreement is signed. Each action checks admin
 * rights itself and is logged.
 */

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/shared/auth/admin";
import { findAccountByLogin } from "@/shared/auth/accounts";
import { logAdminEvent } from "@/shared/auth/admin-store";
import { createInvite, MAX_INVITE_DAYS } from "@/shared/auth/invites";
import { db } from "@/shared/db/client";
import { schools } from "@/shared/db/schema";
import { eq } from "drizzle-orm";
import { addAdvisor, removeAdvisor, setAdvisorView } from "./advisor";
import { verifyGeminiKey } from "@/shared/gemini/verify";
import { getSecretKey } from "@/shared/secrets/key";
import { isGuid } from "./sso/oidc";
import { setSeatLimit } from "./capacity";
import { connectionInfo, removeSchoolConnection, saveSchoolConnection, setConnectionStatus } from "./connections";
import { createSchool, endSchoolLicense, listSchools } from "./schools";

export type SchoolResult = { ok: boolean; message: string; secret?: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

async function adminAndSchool(formData: FormData) {
  const admin = await requireAdmin();
  const school = listSchools(db).find((s) => s.id === text(formData, "schoolId"));
  return { admin, school };
}

const log = (admin: { accountId: string; username: string }, action: string, target?: string) =>
  logAdminEvent(db, { actorAccountId: admin.accountId, actorName: admin.username, action, target });

const done = (message: string, secret?: string): SchoolResult => {
  revalidatePath("/admin/schools");
  return { ok: true, message, secret };
};

export async function adminCreateSchool(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const admin = await requireAdmin();
  const made = createSchool(db, text(formData, "name"));
  if (!made) return { ok: false, message: "Give the school a name that is not already in the list." };
  log(admin, "made school", made.name);
  return done(`Added ${made.name}.`);
}

/** Turns the advisor view on or off. On needs the box ticked: the data agreement is signed. */
export async function adminSetAdvisorView(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  const on = text(formData, "on") === "yes";
  if (on && text(formData, "agreement") !== "yes")
    return { ok: false, message: "Tick the box: the data agreement with the school is signed." };
  if (on && school.status === "ended") return { ok: false, message: "This school's license has ended." };
  setAdvisorView(db, school.id, on);
  log(admin, on ? "turned the advisor view on" : "turned the advisor view off", school.name);
  return done(on ? "The advisor view is on for this school." : "The advisor view is off.");
}

export async function adminCreateSchoolInvite(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  if (school.status === "ended") return { ok: false, message: "This school's license has ended." };
  const label = text(formData, "label").trim() || `${school.name} student`;
  const days = Number(text(formData, "days") || 30);
  if (!Number.isInteger(days) || days < 1 || days > MAX_INVITE_DAYS)
    return { ok: false, message: `Days must be a whole number from 1 to ${MAX_INVITE_DAYS}.` };
  const { code, expiresAt } = createInvite(db, { label, days, schoolId: school.id });
  log(admin, "made school invite", `${school.name}: ${label}`);
  return done(
    `Invite for ${school.name}, good until ${expiresAt.toLocaleDateString("en-US")}. One use. Shown only now:`,
    code,
  );
}

export async function adminAddAdvisor(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  const account = findAccountByLogin(db, text(formData, "login").trim());
  if (!account) return { ok: false, message: "No account has that username or email. They need to sign up first." };
  addAdvisor(db, school.id, account.id);
  log(admin, "made an advisor", `${account.username} → ${school.name}`);
  return done(`${account.username} is now an advisor for ${school.name}.`);
}

export async function adminRemoveAdvisor(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const admin = await requireAdmin();
  removeAdvisor(db, text(formData, "accountId"));
  log(admin, "removed an advisor");
  return done("Removed.");
}

/** Ends a school's license: students become individuals, the advisor view goes off. Needs the school's name typed. */
export async function adminEndLicense(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  if (text(formData, "confirm").trim().toLowerCase() !== school.name.toLowerCase())
    return { ok: false, message: "Type the school's name to confirm." };
  endSchoolLicense(db, school.id);
  log(admin, "ended a school license", school.name);
  return done("License ended. Its students keep their accounts as individuals.");
}

/** Seat limit and email domains for a school. A blank limit means no limit. */
export async function adminSetCapacity(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  const raw = text(formData, "seatLimit").trim();
  const limit = raw === "" ? null : Number(raw);
  if (limit !== null && !Number.isFinite(limit)) return { ok: false, message: "The seat limit must be a number." };
  const domains = text(formData, "emailDomains")
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((d) => d.replace(/^@/, ""))
    .filter((d) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(d))
    .join(", ");
  setSeatLimit(db, school.id, limit);
  db.update(schools)
    .set({ emailDomains: domains || null })
    .where(eq(schools.id, school.id))
    .run();
  log(admin, "set school capacity", school.name);
  return done("Saved.");
}

/** Saves the school's own Gemini key after Google confirms it works, and sets the per-student monthly allowance. */
export async function adminSetSchoolAiKey(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  const capRaw = text(formData, "monthlyCap").trim();
  const cap = capRaw === "" ? null : Math.floor(Number(capRaw));
  if (cap !== null && (!Number.isFinite(cap) || cap < 1 || cap > 100000))
    return { ok: false, message: "The monthly allowance must be a whole number from 1 to 100000." };
  db.update(schools).set({ aiMonthlyCapPerStudent: cap }).where(eq(schools.id, school.id)).run();
  const key = text(formData, "apiKey").trim();
  if (!key) return done("Allowance saved. The key was left as it is.");
  const live = await verifyGeminiKey(key);
  if (!live.ok) return { ok: false, message: live.message };
  saveSchoolConnection(db, school.id, "gemini", { secret: key }, getSecretKey());
  setConnectionStatus(db, school.id, "gemini", "ok");
  log(admin, "saved the school AI key", school.name);
  return done("The school's key works and is now used for its students.");
}

export async function adminRemoveSchoolAiKey(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  removeSchoolConnection(db, school.id, "gemini");
  log(admin, "removed the school AI key", school.name);
  return done("Removed. Students fall back to their own key or the site's.");
}

/** The school's Microsoft (Entra) sign-in settings. A blank secret keeps the saved one. */
export async function adminSetSso(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  const tenantId = text(formData, "tenantId").trim();
  const clientId = text(formData, "clientId").trim();
  const advisorGroupId = text(formData, "advisorGroupId").trim();
  if (!isGuid(tenantId))
    return { ok: false, message: "The directory (tenant) id is a code like 1111aaaa-22bb-33cc-44dd-555555eeeeee." };
  if (!isGuid(clientId))
    return { ok: false, message: "The application (client) id is a code like 1111aaaa-22bb-33cc-44dd-555555eeeeee." };
  if (advisorGroupId && !isGuid(advisorGroupId))
    return { ok: false, message: "The advisor group id must be a code like the others, or blank." };
  const secret = text(formData, "clientSecret").trim();
  const hasSecret = !!connectionInfo(db, school.id, "sso")?.secretSet;
  if (!secret && !hasSecret)
    return { ok: false, message: "Paste the client secret value from the school's app registration." };
  saveSchoolConnection(
    db,
    school.id,
    "sso",
    { config: { tenantId, clientId, ...(advisorGroupId ? { advisorGroupId } : {}) }, ...(secret ? { secret } : {}) },
    getSecretKey(),
  );
  log(admin, "saved the school sign-in settings", school.name);
  return done(
    "Saved. Test it by signing in with a school email on the sign-in page; it turns green after the first success.",
  );
}

export async function adminRemoveSso(_prev: SchoolResult, formData: FormData): Promise<SchoolResult> {
  const { admin, school } = await adminAndSchool(formData);
  if (!school) return { ok: false, message: "That school no longer exists." };
  removeSchoolConnection(db, school.id, "sso");
  log(admin, "removed the school sign-in settings", school.name);
  return done("Removed. Students can still join with an invite code.");
}
