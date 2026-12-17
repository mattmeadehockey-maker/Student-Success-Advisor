"use server";

/**
 * Settings → Account: change the password, sign out of every browser, delete the account and its data.
 * Each acts only on the signed-in account, and the two that matter re-ask for the current password.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/features/courses/actions";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { deleteStudentUploads } from "@/features/courses/syllabus/uploads";
import { clearStatsCache } from "@/shared/stats/memo";
import { deleteAccountAndData, deleteSessionsFor, findAccountById, setPassword, setStudentName } from "./accounts";
import { addLeavingNote } from "@/shared/feedback/feedback";
import { hashPassword, verifyPassword } from "./password";
import { currentSession, currentSessionToken, endSession } from "./session";
import { lockedFor, recordFailure, recordSuccess } from "./throttle";
import { checkNewPassword, validateName } from "./validate";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** The signed-in account, after checking the password they typed. Wrong guesses count toward the sign-in lock. */
async function accountWithPassword(
  password: string,
): Promise<{ ok: true; id: string; username: string } | { ok: false; message: string }> {
  const session = await currentSession();
  if (!session) redirect("/login"); // a signed-out browser goes to the sign-in page (students and staff alike)
  const account = session ? findAccountById(db, session.accountId) : null;
  if (!account) return { ok: false, message: "You're not signed in." };

  const wait = lockedFor(account.username);
  if (wait > 0)
    return { ok: false, message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.` };
  if (!password || !(await verifyPassword(password, account.passwordHash))) {
    recordFailure(account.username);
    return { ok: false, message: "That isn't your current password." };
  }
  recordSuccess(account.username);
  return { ok: true, id: account.id, username: account.username };
}

export async function changePassword(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const next = text(formData, "newPassword");
  const who = await accountWithPassword(text(formData, "currentPassword"));
  if (!who.ok) return { ok: false, message: who.message };

  const problem = checkNewPassword(next, text(formData, "confirm"), who.username);
  if (problem) return { ok: false, message: problem };

  // Every other browser is signed out; this one stays signed in.
  setPassword(db, who.id, await hashPassword(next), { exceptToken: await currentSessionToken() });
  revalidatePath("/", "layout");
  return { ok: true, message: "Password changed. Other browsers were signed out." };
}

export async function signOutEverywhere(): Promise<void> {
  const session = await currentSession();
  if (!session) redirect("/login");
  deleteSessionsFor(db, session.accountId);
  await endSession();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function deleteMyAccount(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  if (text(formData, "understood") !== "yes") return { ok: false, message: "Tick the box to confirm." };
  // Staff accounts belong to their institution's records: an Administrator or the site owner removes them.
  if ((await currentSession())?.role === "staff")
    return { ok: false, message: "Ask your institution's Administrator to remove your account." };
  const who = await accountWithPassword(text(formData, "currentPassword"));
  if (!who.ok) return { ok: false, message: who.message };

  addLeavingNote(db, text(formData, "leaving"));
  const studentId = deleteAccountAndData(db, who.id);
  if (studentId) {
    await deleteStudentUploads(studentId);
    // Their statistics leave the server's memory with their data.
    clearStatsCache(studentId);
  }
  await endSession();
  revalidatePath("/", "layout");
  redirect("/login");
}

/** Saves the signed-in student's first and last name (Settings → Account, and the Home banner). */
export async function updateName(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await getCurrentStudent();
  const check = validateName(text(formData, "firstName"), text(formData, "lastName"));
  if (!check.ok) return { ok: false, message: check.errors.firstName ?? check.errors.lastName ?? "Check your name." };
  setStudentName(db, student.id, check.value.firstName, check.value.lastName);
  revalidatePath("/", "layout");
  return { ok: true, message: "Name saved." };
}
