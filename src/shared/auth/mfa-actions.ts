"use server";

/**
 * Two-step sign-in. The sign-in action (actions.ts) stops after the password for an account that has it on and sets
 * a signed five-minute cookie; `verifySecondStep` checks the code and only then starts the session. The other actions
 * run on Settings → You and are for the site owner. All of them re-check who is asking.
 */

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/shared/db/client";
import { getSecretKey } from "@/shared/secrets/key";
import { logHealth } from "@/shared/health/log";
import { findAccountById } from "./accounts";
import { requireOwner } from "./admin";
import { logAdminEvent } from "./admin-store";
import { clientAddress } from "./client-ip";
import { MFA_COOKIE } from "./constants";
import { beginEnroll, checkSecondStep, confirmEnroll, disableMfa, mfaOn, readChallenge } from "./mfa";
import { verifyPassword } from "./password";
import { limitedFor, recordHit, SIGN_IN_FAILURES, waitText } from "./rate-limit";
import { startSession } from "./session";
import { lockedFor, recordFailure, recordSuccess } from "./throttle";

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

export type MfaState = { message?: string; codes?: string[] } | null;

/** The code or recovery code, after the password. Starts the session only if it is right. */
export async function verifySecondStep(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const store = await cookies();
  const id = readChallenge(store.get(MFA_COOKIE)?.value, getSecretKey());
  if (!id) redirect("/login?sso=" + encodeURIComponent("That sign-in took too long. Start again."));
  const account = findAccountById(db, id);
  if (!account || account.disabledAt || !mfaOn(db, id)) redirect("/login");

  const address = await clientAddress();
  const addressWait = limitedFor(SIGN_IN_FAILURES, address);
  if (addressWait > 0) return { message: waitText(addressWait) };
  const key = `mfa:${id}`;
  const wait = lockedFor(key);
  if (wait > 0) return { message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.` };

  const used = checkSecondStep(db, id, text(formData, "code"), getSecretKey());
  if (!used) {
    recordFailure(key);
    recordHit(SIGN_IN_FAILURES, address);
    logHealth(db, { kind: "signin", ok: false, source: "second-step" });
    return { message: "That code didn't work. Check the 6 digits in your app, or use a recovery code." };
  }
  recordSuccess(key);
  store.delete(MFA_COOKIE);
  logHealth(db, { kind: "signin", ok: true, source: used === "recovery" ? "recovery-code" : "second-step" });
  await startSession(id);
  revalidatePath("/", "layout");
  if (account.role === "staff") redirect(account.mustChangePassword ? "/staff/account" : "/staff");
  redirect(account.mustChangePassword ? "/settings/account" : "/");
}

/** Owner: makes a new secret to enter in an authenticator app. It does nothing until the first code is confirmed. */
export async function beginMfaSetup(): Promise<void> {
  const me = await requireOwner();
  if (mfaOn(db, me.accountId)) return;
  beginEnroll(db, me.accountId, getSecretKey());
  revalidatePath("/settings/account");
}

/** Owner: the first code from the app turns it on; the recovery codes come back once. */
export async function confirmMfaSetup(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const me = await requireOwner();
  const key = `mfa-setup:${me.accountId}`;
  const wait = lockedFor(key);
  if (wait > 0) return { message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.` };
  const codes = confirmEnroll(db, me.accountId, text(formData, "code"), getSecretKey());
  if (!codes) {
    recordFailure(key);
    return { message: "That code didn't match. Wait for the next one in your app and try again." };
  }
  recordSuccess(key);
  logAdminEvent(db, { actorAccountId: me.accountId, actorName: me.username, action: "two-step sign-in turned on" });
  revalidatePath("/settings/account");
  return { codes };
}

/** Owner: turns it off; needs the password and a current code (or recovery code). */
export async function turnOffMfa(_prev: MfaState, formData: FormData): Promise<MfaState> {
  const me = await requireOwner();
  const account = findAccountById(db, me.accountId);
  if (!account || !mfaOn(db, me.accountId)) return { message: "Two-step sign-in is already off." };
  const key = `mfa-off:${me.accountId}`;
  const wait = lockedFor(key);
  if (wait > 0) return { message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.` };
  const goodPassword = await verifyPassword(text(formData, "currentPassword"), account.passwordHash);
  const goodCode = goodPassword && checkSecondStep(db, me.accountId, text(formData, "code"), getSecretKey()) !== null;
  if (!goodPassword || !goodCode) {
    recordFailure(key);
    return { message: "The password or the code was wrong." };
  }
  recordSuccess(key);
  disableMfa(db, me.accountId);
  logAdminEvent(db, { actorAccountId: me.accountId, actorName: me.username, action: "two-step sign-in turned off" });
  revalidatePath("/settings/account");
  return { message: "Two-step sign-in is off." };
}
