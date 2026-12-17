"use server";

/**
 * What an admin can do from the Admin page. Each action checks admin rights itself (requireOwner), acts on one
 * account named by id, never on the admin's own account where that could lock them out, and is logged.
 */

import { recordEvent } from "@/shared/institution/events";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { notifyOwnerAction } from "@/shared/institution/notify";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentStudent } from "@/shared/data/courses";
import { recordUse } from "@/shared/usage/usage";
import { checkAiPrices, setAiPrices } from "@/shared/gemini/hosted-stats";
import { createDemoStudent, DEMO_COOKIE, deleteDemoStudents } from "@/shared/data/demo";
import { db } from "@/shared/db/client";
import { deleteStudentUploads } from "@/features/courses/syllabus/uploads";
import { clearStatsCache } from "@/shared/stats/memo";
import { deleteAccountAndData, findAccountById } from "./accounts";
import { adminCount, logAdminEvent, setAdmin, setDisabled } from "./admin-store";
import { requireOwner } from "./admin";
import { markEmailVerified } from "./email-tokens";
import { createInvite, DEFAULT_INVITE_DAYS, MAX_INVITE_DAYS, revokeInvite } from "./invites";
import { sendLogged, sendPasswordResetEmail, sendVerificationEmail } from "./mailer";
import path from "node:path";
import { backupDatabase } from "@/features/data/lib/backup";
import { defaultDbPath } from "@/shared/db/connection";
import { appLink, emailConfig } from "@/shared/email/config";
import { testEmailMessage } from "@/shared/email/templates";
import { pdfText } from "@/shared/knowledge/pdf-text";
import { readWebAddress, WebReadError } from "@/shared/knowledge/web-text";
import { addLibraryDoc, deleteLibraryDoc, getLibraryDoc } from "@/shared/knowledge/library";
import { afterLibraryChange, refreshLibraryDoc, siteGeminiKey } from "@/shared/knowledge/library-sync";
import { eq } from "drizzle-orm";
import { accountProfiles, LIBRARY_KINDS, studentFiles } from "@/shared/db/schema";
import { readUpload } from "@/features/courses/syllabus/uploads";
import { indexedFileText } from "@/features/files/store";
import { flyRestart } from "@/shared/connections/providers";
import {
  connectionToken,
  flyAppName,
  PROVIDERS,
  removeConnection,
  saveConnection,
  setFlyAppName,
} from "@/shared/connections/store";
import { getSecretKey } from "@/shared/secrets/key";
import { siteKey } from "@/shared/gemini/config";
import { stopUsingSiteKey, adoptAsSiteKey } from "@/shared/gemini/site-key";
import { verifyGeminiKey } from "@/shared/gemini/verify";
import { serverEnv } from "@/shared/lib/env";
import { setDone } from "@/shared/feedback/feedback";
import { addCost, removeCost } from "@/shared/costs/costs";
import { resetPassword } from "./reset";
import { checkBookingUrl, setBookingLink } from "@/shared/institution/booking";
import { isCadence, pauseFor, resume, setCadence } from "@/features/email/preferences";
import { addTag, removeTag } from "@/features/email/tags";
import {
  checkMonitorLink,
  checkSupportText,
  isSignupPolicy,
  setMonitorLink,
  setSignupPolicy,
  setSupportText,
} from "./site-settings";

export type AdminResult = { ok: boolean; message: string; secret?: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

function done(message: string, secret?: string): AdminResult {
  revalidatePath("/owner", "layout");
  return { ok: true, message, secret };
}

/** The admin and the account they picked. Refuses the admin's own account when `notSelf`. */
async function target(formData: FormData, notSelf: boolean) {
  const admin = await requireOwner();
  const account = findAccountById(db, text(formData, "accountId"));
  if (!account) return { ok: false, admin, error: "That account no longer exists." } as const;
  if (notSelf && account.id === admin.accountId)
    return { ok: false, admin, error: "You can't do that to your own account here." } as const;
  return { ok: true, admin, account } as const;
}

/** Like `target`, for actions that act on a student's data: a staff account has none. */
async function studentTarget(formData: FormData, notSelf: boolean) {
  const t = await target(formData, notSelf);
  if (!t.ok) return t;
  if (!t.account.studentId)
    return { ok: false, admin: t.admin, error: "That is a staff account, with no student data." } as const;
  return { ok: true, admin: t.admin, account: t.account, studentId: t.account.studentId } as const;
}

/** The owner acting on an institution student's account is written to the institution's record and emailed to its Administrators, unless it is to stop abuse or a security problem. */
async function tellInstitution(studentId: string | null, what: string, security: boolean) {
  const inst = studentId ? institutionOfStudent(db, studentId) : null;
  if (!inst) return;
  recordEvent(db, inst.id, "owner.account_action", "Support", security ? `${what} (security)` : what);
  if (!security) await notifyOwnerAction(inst.id, what);
}

const log = (admin: { accountId: string; username: string }, action: string, targetName?: string) =>
  logAdminEvent(db, { actorAccountId: admin.accountId, actorName: admin.username, action, target: targetName });

export async function adminResendVerification(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  if (t.account.emailVerifiedAt) return { ok: false, message: `${t.account.username}'s email is already confirmed.` };
  const sent = await sendVerificationEmail(t.account.id);
  if (!sent.ok) return sent;
  log(t.admin, "sent confirmation email", t.account.username);
  return done(`Sent a new confirmation link to ${t.account.email}.`);
}

export async function adminMarkVerified(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  markEmailVerified(db, t.account.id);
  log(t.admin, "marked email confirmed", t.account.username);
  return done(`${t.account.username}'s email is marked confirmed.`);
}

export async function adminSendReset(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  const sent = await sendPasswordResetEmail(t.account.id);
  if (!sent.ok) return sent;
  log(t.admin, "sent password reset email", t.account.username);
  return done(`Sent a password reset link to ${t.account.email}.`);
}

export async function adminOneTimePassword(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, true);
  if (!t.ok) return { ok: false, message: t.error };
  const result = await resetPassword(db, t.account.username);
  if (!result.ok) return { ok: false, message: "That account no longer exists." };
  log(t.admin, "made a one-time password", t.account.username);
  return done(
    `One-time password for ${t.account.username}. Give it to them privately; it's shown only now. They're signed out everywhere and asked to change it.`,
    result.password,
  );
}

export async function adminSetDisabled(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, true);
  if (!t.ok) return { ok: false, message: t.error };
  const disable = text(formData, "disable") === "yes";
  if (disable && t.account.isOwner && adminCount(db) <= 1)
    return { ok: false, message: "That's the last admin; make someone else admin first." };
  await tellInstitution(
    t.account.studentId,
    disable ? "switched off" : "switched on",
    text(formData, "security") === "yes",
  );
  setDisabled(db, t.account.id, disable);
  log(t.admin, disable ? "turned off account" : "turned on account", t.account.username);
  return done(
    disable ? `${t.account.username} is turned off and signed out.` : `${t.account.username} can sign in again.`,
  );
}

export async function adminSetAdmin(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, true);
  if (!t.ok) return { ok: false, message: t.error };
  const makeAdmin = text(formData, "admin") === "yes";
  if (makeAdmin && !t.account.emailVerifiedAt)
    return { ok: false, message: "Confirm their email first; only confirmed accounts can be admins." };
  setAdmin(db, t.account.id, makeAdmin);
  log(t.admin, makeAdmin ? "made admin" : "removed admin", t.account.username);
  return done(makeAdmin ? `${t.account.username} is now an admin.` : `${t.account.username} is no longer an admin.`);
}

export async function adminDeleteAccount(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await target(formData, true);
  if (!t.ok) return { ok: false, message: t.error };
  if (text(formData, "confirmUsername").trim() !== t.account.username)
    return { ok: false, message: `Type ${t.account.username} exactly to confirm.` };
  if (t.account.isOwner && adminCount(db) <= 1)
    return { ok: false, message: "That's the last admin; make someone else admin first." };
  await tellInstitution(t.account.studentId, "deleted", text(formData, "security") === "yes");
  const studentId = deleteAccountAndData(db, t.account.id);
  if (studentId) {
    await deleteStudentUploads(studentId);
    clearStatsCache(studentId);
  }
  log(t.admin, "deleted account and data", t.account.username);
  return done(`Deleted ${t.account.username} and all of their data.`);
}

export async function adminSetSignupMode(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const mode = text(formData, "mode");
  if (!isSignupPolicy(mode)) return { ok: false, message: "Pick open, invite only or closed." };
  setSignupPolicy(db, mode);
  log(admin, "set sign-ups", mode);
  revalidatePath("/signup");
  return done(
    mode === "open"
      ? "Anyone with the link can sign up."
      : mode === "invite"
        ? "Sign-ups need an invite code."
        : "Sign-ups are closed.",
  );
}

/** Saves (or clears) the link to the owner's external uptime monitor, so the Site page can jump to it. */
export async function adminSetMonitorLink(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const checked = checkMonitorLink(text(formData, "url"));
  if (!checked.ok) return checked;
  setMonitorLink(db, checked.url);
  log(admin, checked.url ? "saved the monitor link" : "removed the monitor link");
  revalidatePath("/owner/site");
  return done(checked.url ? "Saved." : "Removed.");
}

/** Saves (or, left empty, removes) a school's advising booking page, which the Advisor's "talk to your advisor" card opens. */
export async function adminSetBookingLink(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const school = text(formData, "school").trim();
  if (!school) return { ok: false, message: "Name the school." };
  const checked = checkBookingUrl(text(formData, "url"));
  if (!checked.ok) return checked;
  setBookingLink(db, school, checked.url, text(formData, "label"));
  log(admin, checked.url ? `saved the booking link for ${school}` : `removed the booking link for ${school}`);
  revalidatePath("/owner/library");
  return done(checked.url ? "Saved." : "Removed.");
}

/** Saves (or resets) the support contacts the Advisor shares with a student who writes about distress. */
export async function adminSetSupportText(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const checked = checkSupportText(text(formData, "text"));
  if (!checked.ok) return checked;
  setSupportText(db, checked.text);
  log(admin, checked.text ? "saved the support contacts" : "reset the support contacts");
  revalidatePath("/owner/site");
  return done(checked.text ? "Saved. The Advisor uses this from the next question." : "Back to the default text.");
}

/** Makes a backup copy of the database right now (the same kind the daily job makes). */
export async function adminBackupNow(): Promise<AdminResult> {
  const admin = await requireOwner();
  try {
    const file = backupDatabase(defaultDbPath(), path.join(path.dirname(defaultDbPath()), "backups"));
    log(admin, "made a backup", path.basename(file));
    return done(`Backed up as ${path.basename(file)}. A backup made today replaces the earlier one from today.`);
  } catch {
    return { ok: false, message: "The backup didn't work. Try again, or ask whoever runs the site." };
  }
}

/** Sends a test email to the admin's own address, to prove email works end to end. */
export async function adminSendTestEmail(): Promise<AdminResult> {
  const admin = await requireOwner();
  const account = findAccountById(db, admin.accountId);
  if (!account) return { ok: false, message: "Couldn't find your account." };
  const sent = await sendLogged("test", testEmailMessage(account.email, account.username, appLink(emailConfig(), "/")));
  if (!sent.ok) return sent;
  log(admin, "sent a test email", account.username);
  return done(`Sent a test email to ${account.email}. If it doesn't arrive in a minute, check spam.`);
}

/** Turns demo mode on: seeds a fake student and shows it instead of the admin's own data. */
export async function adminStartDemo(): Promise<void> {
  const admin = await requireOwner();
  const { timezone } = await getCurrentStudent();
  const id = await createDemoStudent(timezone);
  (await cookies()).set(DEMO_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  log(admin, "started demo mode");
  revalidatePath("/", "layout");
  redirect("/");
}

/** Leaves demo mode (banner button and Admin page): removes the fake data and shows the real data again. */
export async function exitDemo(): Promise<void> {
  const admin = await requireOwner();
  await deleteDemoStudents();
  (await cookies()).delete(DEMO_COOKIE);
  log(admin, "ended demo mode");
  revalidatePath("/", "layout");
  redirect("/owner/site");
}

export async function adminCreateInvite(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const label = text(formData, "label").trim();
  const days = Number(text(formData, "days") || DEFAULT_INVITE_DAYS);
  if (!label) return { ok: false, message: "Say who it's for." };
  if (!Number.isInteger(days) || days < 1 || days > MAX_INVITE_DAYS)
    return { ok: false, message: `Days must be a whole number from 1 to ${MAX_INVITE_DAYS}.` };
  const { code, expiresAt } = createInvite(db, { label, days });
  recordUse(db, (await getCurrentStudent()).id, "invite");
  log(admin, "made invite", label);
  return done(`Invite for ${label}, good until ${expiresAt.toLocaleDateString("en-US")}. Shown only now:`, code);
}

export async function adminRevokeInvite(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const removed = revokeInvite(db, text(formData, "inviteId"));
  if (!removed) return { ok: false, message: "That invite was already used or removed." };
  log(admin, "revoked invite");
  return done("Invite revoked.");
}

const MAX_LIBRARY_PDF_BYTES = 10 * 1024 * 1024;

/** Adds a document to the shared school library, from a PDF, a web address or pasted text, tagged with a school (blank = everyone). */
export async function adminAddLibraryDoc(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const title = text(formData, "title").trim();
  const kindRaw = text(formData, "kind");
  const kind = LIBRARY_KINDS.find((k) => k === kindRaw);
  if (!title) return { ok: false, message: "Give the document a title." };
  if (!kind) return { ok: false, message: "Pick what kind of document it is." };
  let body = text(formData, "text");
  const file = formData.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_LIBRARY_PDF_BYTES) return { ok: false, message: "That PDF is over 10 MB." };
    body = await pdfText(new Uint8Array(await file.arrayBuffer()));
    if (!body)
      return { ok: false, message: "No text could be read from that PDF (it may be a scan). Paste the text instead." };
  }
  const school = text(formData, "school").trim() || null;
  const webAddress = text(formData, "webAddress").trim();
  const sourceUrl = webAddress;
  let readNote = "";
  if (webAddress && !(file instanceof File && file.size > 0)) {
    try {
      const read = await readWebAddress(webAddress, { followLinks: formData.get("followLinks") === "on" });
      body = read.text;
      const words = body.split(/\s+/).length;
      readNote = ` Read ${read.pages.length} page${read.pages.length === 1 ? "" : "s"}, about ${words.toLocaleString("en-US")} words.`;
      if (read.truncated || read.skipped.length > 0)
        readNote += ` ${read.skipped.length} not used: ${read.skipped
          .slice(0, 3)
          .map((s) => s.reason)
          .join("; ")}${read.skipped.length > 3 ? "; …" : ""}.`;
    } catch (e) {
      if (e instanceof WebReadError) return { ok: false, message: e.message };
      return { ok: false, message: "That web address couldn't be read. Paste the page's text instead." };
    }
  }
  const fromWeb = !!webAddress && !(file instanceof File && file.size > 0) && !!readNote;
  const id = addLibraryDoc(db, {
    title,
    kind,
    school,
    sourceUrl,
    text: body,
    followLinks: fromWeb && formData.get("followLinks") === "on",
    fetchedAt: fromWeb ? new Date() : null,
  });
  recordUse(db, (await getCurrentStudent()).id, "library");
  if (!id)
    return { ok: false, message: "There was no text to save. Choose a PDF, enter a web address or paste some text." };
  log(admin, "added a library document", title);
  // Vectors for searching by meaning, and a calendar's dates for the fact sheet.
  const { dates } = await afterLibraryChange(id);
  const dateNote =
    kind === "calendar"
      ? dates === null
        ? " Its dates couldn't be read yet (no site AI key, or Gemini failed); Refresh to try again."
        : ` Found ${dates} calendar date${dates === 1 ? "" : "s"}.`
      : "";
  return done(
    `Added "${title}" for ${school ?? "every school"}.${readNote}${dateNote} The Advisor can use it right away.`,
  );
}

const PROMOTED_KIND = { policy: "policy", handbook: "handbook", requirements: "catalog", other: "guide" } as const;

/** Copies a student's shareable document into the shared school library, under that student's school (nothing names the student). */
export async function adminPromoteFile(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const file = db
    .select()
    .from(studentFiles)
    .where(eq(studentFiles.id, text(formData, "fileId")))
    .get();
  if (!file || !file.shareable || file.promotedLibraryDocId)
    return { ok: false, message: "That file isn't available to add." };
  let body = "";
  try {
    body = await pdfText(await readUpload(file.studentId, file.filePath));
  } catch {
    body = "";
  }
  if (!body) body = indexedFileText(db, file.studentId, file.id);
  const school =
    db
      .select({ s: accountProfiles.school })
      .from(accountProfiles)
      .where(eq(accountProfiles.studentId, file.studentId))
      .get()
      ?.s?.trim() || null;
  const title = (text(formData, "title").trim() || file.originalName.replace(/.pdf$/i, "")).slice(0, 160);
  const id = addLibraryDoc(db, { title, kind: PROMOTED_KIND[file.kind], school, sourceUrl: "", text: body });
  if (!id) return { ok: false, message: "There was no text to add." };
  db.update(studentFiles).set({ promotedLibraryDocId: id }).where(eq(studentFiles.id, file.id)).run();
  log(admin, "added a student file to the library", title);
  await afterLibraryChange(id);
  return done(`Added "${title}" for ${school ?? "every school"}. Every student at that school can now find it.`);
}

/** Reads a web document again (its pages may have changed), or a calendar's dates again. */
export async function adminRefreshLibraryDoc(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const docId = text(formData, "docId");
  const doc = getLibraryDoc(db, docId);
  if (!doc) return { ok: false, message: "That document is gone." };
  if (!doc.sourceUrl) {
    if (doc.kind !== "calendar")
      return { ok: false, message: "Nothing to read again: it wasn't added from a web address." };
    if (!siteGeminiKey())
      return { ok: false, message: "The site has no AI key (HOSTED_GEMINI_API_KEY), so the dates can't be read." };
    const { dates } = await afterLibraryChange(doc.id);
    return dates === null
      ? { ok: false, message: "Gemini couldn't read the dates just now. Try again in a minute." }
      : done(`Read ${dates} dates from "${doc.title}" again.`);
  }
  const r = await refreshLibraryDoc(doc.id);
  if (r.ok) log(admin, "refreshed a library document", doc.title);
  return r.ok ? done(r.message) : { ok: false, message: r.message };
}

export async function adminDeleteLibraryDoc(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const title = text(formData, "title");
  if (!deleteLibraryDoc(db, text(formData, "docId"))) return { ok: false, message: "That document is already gone." };
  log(admin, "removed a library document", title);
  return done(`Removed "${title}".`);
}

/** Saves, replaces or removes the key for Fly or Resend (and the Fly app name). The key is never shown again. */
export async function adminSaveConnection(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  // The site's Gemini key is chosen with its own button (it copies the admin's saved key), never pasted here.
  const provider = PROVIDERS.find((p) => p !== "gemini" && p === text(formData, "provider"));
  if (!provider) return { ok: false, message: "Unknown service." };
  if (text(formData, "remove")) {
    removeConnection(db, provider);
    log(admin, "removed a saved key", provider);
    return done(`Removed the saved ${provider === "fly" ? "Fly" : "Resend"} key.`);
  }
  const token = text(formData, "token").trim();
  const app = text(formData, "app").trim();
  if (provider === "fly" && app) {
    if (!/^[a-z0-9-]{1,60}$/i.test(app)) return { ok: false, message: "That doesn't look like a Fly app name." };
    setFlyAppName(db, app);
  }
  if (!token)
    return provider === "fly" && app ? done("Saved the app name.") : { ok: false, message: "Paste a key first." };
  if (token.length < 10 || token.length > 2000) return { ok: false, message: "That doesn't look like a key." };
  saveConnection(db, provider, token, getSecretKey());
  log(admin, "saved a key", provider);
  return done(`Saved. The ${provider === "fly" ? "Fly" : "Resend"} key is stored encrypted and won't be shown again.`);
}

/** Restarts the site's server on Fly (about half a minute offline). */
export async function adminRestartSite(): Promise<AdminResult> {
  const admin = await requireOwner();
  const token = connectionToken(db, "fly", getSecretKey());
  if (!token) return { ok: false, message: "Save a Fly key first." };
  const result = await flyRestart(token, flyAppName(db));
  if (result.ok) log(admin, "restarted the site", flyAppName(db));
  return result.ok ? done(result.message) : result;
}

/** Marks a feedback note or idea done (or open again). */
export async function adminSetFeedbackDone(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const done_ = text(formData, "done") === "1";
  setDone(db, text(formData, "id"), done_);
  log(admin, done_ ? "marked feedback done" : "reopened feedback");
  return done(done_ ? "Marked done." : "Reopened.");
}

/** Records one bill (Fly, Resend, domain...) for a month. */
export async function adminAddCost(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const r = addCost(db, {
    month: text(formData, "month"),
    label: text(formData, "label"),
    amount: text(formData, "amount"),
  });
  if (!r.ok) return r;
  log(admin, "added a cost", text(formData, "label"));
  return done("Added.");
}

export async function adminRemoveCost(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  removeCost(db, text(formData, "id"));
  log(admin, "removed a cost");
  return done("Removed.");
}

/** Saves the rough price of one included-AI chat message and one reading, used for the cost estimate. */
export async function adminSetAiPrices(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const admin = await requireOwner();
  const checked = checkAiPrices(text(formData, "chat"), text(formData, "doc"));
  if (!checked.ok) return checked;
  setAiPrices(db, checked.prices);
  log(admin, "set the included-AI prices");
  revalidatePath("/owner/costs");
  return done("Saved.");
}

/** Makes the admin's own saved Gemini key the site's key (Owner → Platform). The key never leaves the server. */
export async function adminUseMyGeminiKeyForSite(): Promise<AdminResult> {
  const admin = await requireOwner();
  const me = findAccountById(db, admin.accountId);
  if (!me?.studentId) return { ok: false, message: "Your account wasn't found." };
  const result = await adoptAsSiteKey(db, me.studentId, getSecretKey(), (k) => verifyGeminiKey(k));
  if (!result.ok) return result;
  log(admin, "made their Gemini key the site's key");
  revalidatePath("/", "layout");
  return done(result.message);
}

/** Goes back to the HOSTED_GEMINI_API_KEY server setting. */
export async function adminStopSiteGeminiKey(): Promise<AdminResult> {
  const admin = await requireOwner();
  stopUsingSiteKey(db);
  log(admin, "stopped using their Gemini key for the site");
  revalidatePath("/", "layout");
  return done(serverEnv().hostedGeminiApiKey ? "Back to the server's key." : "The site has no AI key of its own now.");
}

/** Checks the key the site's AI runs on with Google, without changing anything. */
export async function adminTestSiteGeminiKey(): Promise<AdminResult> {
  await requireOwner();
  const key = siteKey();
  if (!key) return { ok: false, message: "The site has no AI key of its own." };
  const live = await verifyGeminiKey(key);
  return live.ok
    ? done("Google accepts the site's key. The site's AI is working.")
    : { ok: false, message: live.message };
}

/** Email: put a tag on one student ("test", "beta", "vip", "do_not_email" or your own). */
export async function adminAddTag(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await studentTarget(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  const r = addTag(db, t.studentId, text(formData, "tag"), t.admin.username);
  if (!r.ok) return { ok: false, message: r.message };
  log(t.admin, `tagged ${r.tag}`, t.account.username);
  return done(`Tagged ${r.tag}.`);
}

export async function adminRemoveTag(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await studentTarget(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  removeTag(db, t.studentId, text(formData, "tag"));
  log(t.admin, `untagged ${text(formData, "tag").slice(0, 24)}`, t.account.username);
  return done("Tag removed.");
}

/** Email: set how much email one student gets (recorded as an admin choice, so the engine won't change it). */
export async function adminSetEmailCadence(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await studentTarget(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  const cadence = text(formData, "cadence");
  if (!isCadence(cadence)) return { ok: false, message: "Pick normal, light, minimal or off." };
  setCadence(db, t.studentId, cadence, "admin");
  log(t.admin, `set email cadence ${cadence}`, t.account.username);
  return done(`${t.account.username} is on ${cadence}.`);
}

/** Email: pause one student's email for some days (0 ends a pause). */
export async function adminPauseEmail(_prev: AdminResult, formData: FormData): Promise<AdminResult> {
  const t = await studentTarget(formData, false);
  if (!t.ok) return { ok: false, message: t.error };
  const days = Number(text(formData, "days"));
  if (Number.isInteger(days) && days > 0) pauseFor(db, t.studentId, days);
  else resume(db, t.studentId);
  log(t.admin, days > 0 ? `paused email ${days}d` : "resumed email", t.account.username);
  return done(days > 0 ? `Email paused for ${days} days.` : "Email resumed.");
}
