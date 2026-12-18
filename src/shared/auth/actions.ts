"use server";

import { inviteCodeInstitutionId } from "@/shared/institution/join";
import { notifySeatsFull } from "@/shared/institution/notify";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/shared/db/client";
import { deleteStudentUploads } from "@/features/courses/syllabus/uploads";
import { createAccount, deleteStaleUnverified, findAccountById, findAccountByLogin, freeUsername } from "./accounts";
import { clientAddress } from "./client-ip";
import { parseRef, REF_COOKIE } from "./ref-code";
import { decoyHash, hashPassword, verifyPassword } from "./password";
import { limitedFor, recordHit, SIGN_IN_FAILURES, SIGN_UPS, waitText } from "./rate-limit";
import { endSession, startSession } from "./session";
import { sendVerificationEmail } from "./mailer";
import { MFA_COOKIE, mfaCookieOptions } from "./constants";
import { mfaOn, signChallenge } from "./mfa";
import { getSecretKey } from "@/shared/secrets/key";
import { currentSignupPolicy } from "./site-settings";
import { lockedFor, recordFailure, recordSuccess } from "./throttle";
import { logHealth } from "@/shared/health/log";
import { usernameFromEmail, validateEmailSignUp, type SignUpField } from "./validate";

export type AuthState = {
  /** A problem with the whole form ("Wrong email or password."). */
  message?: string;
  /** Problems with single fields. */
  fields?: Partial<Record<SignUpField, string>>;
  /** What was typed, so the form can fill itself back in. Never the password. */
  values?: { username: string; email: string; firstName?: string; lastName?: string };
} | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** Clears pages the browser cached for whoever was signed in before. */
function forgetCachedPages() {
  revalidatePath("/", "layout");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const input = { email: text(formData, "email"), password: text(formData, "password") };
  const values = { username: "", email: input.email.trim() };

  // Count every attempt before doing anything costly, so guessing invite codes or making accounts in bulk is slow.
  const address = await clientAddress();
  const wait = limitedFor(SIGN_UPS, address);
  if (wait > 0) return { message: waitText(wait), values };
  recordHit(SIGN_UPS, address);

  const check = validateEmailSignUp(input);
  if (!check.ok) return { fields: check.errors, values };

  // Sign-ups never confirmed within a week give their username and email back.
  for (const studentId of deleteStaleUnverified(db)) await deleteStudentUploads(studentId);

  const created = createAccount(
    db,
    {
      // Signing in uses the email; the username is made from it and shown in Settings → You.
      username: freeUsername(db, usernameFromEmail(check.value.email)),
      email: check.value.email,
      passwordHash: await hashPassword(check.value.password),
      signupRef: parseRef((await cookies()).get(REF_COOKIE)?.value),
    },
    { policy: currentSignupPolicy(db), inviteCode: text(formData, "invite") },
  );
  if (!created.ok && created.field === "invite" && /no seats/.test(created.message)) {
    const school = inviteCodeInstitutionId(db, text(formData, "invite"));
    if (school) await notifySeatsFull(school);
  }
  if (!created.ok)
    return created.field === "form"
      ? { message: created.message, values }
      : created.field === "username"
        ? { message: "Something went wrong making your account. Try again.", values }
        : { fields: { [created.field]: created.message }, values };

  (await cookies()).delete(REF_COOKIE);
  await startSession(created.accountId);
  forgetCachedPages();
  // Everyone but the first account confirms their address before using the app. If the email can't go out now,
  // the next page says so and offers to send it again.
  // (The first account, the person setting the app up, starts confirmed.)
  if (findAccountById(db, created.accountId)?.emailVerifiedAt) redirect("/");
  const sent = await sendVerificationEmail(created.accountId);
  redirect(sent.ok ? "/verify-email" : "/verify-email?unsent=1");
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  // One box takes an email or a username (older accounts may still use their username).
  const username = text(formData, "username").trim();
  const password = text(formData, "password");
  const values = { username, email: "" };
  if (!username || !password) return { message: "Enter your email and password.", values };

  const address = await clientAddress();
  const addressWait = limitedFor(SIGN_IN_FAILURES, address);
  if (addressWait > 0) return { message: waitText(addressWait), values };

  const wait = lockedFor(username);
  if (wait > 0)
    return {
      message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.`,
      values,
    };

  const account = findAccountByLogin(db, username);
  // Check against a decoy when there's no such account, so the two cases take the same time.
  const ok = await verifyPassword(password, account?.passwordHash ?? (await decoyHash()));
  if (!account || !ok) {
    recordFailure(username);
    recordHit(SIGN_IN_FAILURES, address);
    logHealth(db, { kind: "signin", ok: false, source: "password" });
    return { message: "Wrong email or password.", values };
  }

  if (account.disabledAt)
    return { message: "This account has been turned off. Ask the person who runs this site.", values };

  recordSuccess(username);
  // Two-step sign-in: the password is only the first step. No session until the code is checked.
  if (mfaOn(db, account.id)) {
    (await cookies()).set(MFA_COOKIE, signChallenge(account.id, getSecretKey()), mfaCookieOptions());
    redirect("/login/verify");
  }
  logHealth(db, { kind: "signin", ok: true, source: "password" });
  await startSession(account.id);
  forgetCachedPages();
  if (!account.emailVerifiedAt) redirect("/verify-email");
  // Staff (advisors and administrators) have their own area; students use the app. After a reset the person is taken
  // straight to the change-password form.
  if (account.role === "staff") redirect(account.mustChangePassword ? "/staff/account" : "/staff");
  redirect(account.mustChangePassword ? "/settings/account" : "/");
}

export async function signOut(): Promise<void> {
  await endSession();
  forgetCachedPages();
  redirect("/login");
}
