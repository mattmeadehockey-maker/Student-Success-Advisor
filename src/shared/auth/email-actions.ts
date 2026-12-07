"use server";

/**
 * The emailed-link flows: confirm your address (and send the link again, or fix a mistyped address) and
 * reset a forgotten password. Links only carry a random token; the page they open asks for a click (or the new
 * password) before the token is spent, so an email scanner that opens links can't use them up.
 */

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/shared/db/client";
import { findAccountById, setPassword } from "./accounts";
import { clientAddress } from "./client-ip";
import {
  changeUnverifiedEmail,
  confirmEmailWithToken,
  consumeEmailToken,
  findAccountByEmail,
  markEmailVerified,
  peekEmailToken,
} from "./email-tokens";
import { sendPasswordResetEmail, sendVerificationEmail } from "./mailer";
import { hashPassword } from "./password";
import {
  limitedFor,
  recordHit,
  RESET_REQUESTS_EMAIL,
  RESET_REQUESTS_IP,
  TOKEN_TRIES,
  VERIFY_RESEND_HOUR,
  VERIFY_RESEND_MINUTE,
  waitText,
} from "./rate-limit";
import { currentSession, startSession } from "./session";
import { checkNewPassword, validateSignUp } from "./validate";

export type FlowState = { ok: boolean; message: string } | null;

const text = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** The signed-in account that still has to confirm its email, or null. */
async function unverifiedAccount() {
  const session = await currentSession();
  if (!session) return null;
  return findAccountById(db, session.accountId);
}

async function resendLimited(accountId: string): Promise<string | null> {
  const wait = Math.max(limitedFor(VERIFY_RESEND_MINUTE, accountId), limitedFor(VERIFY_RESEND_HOUR, accountId));
  if (wait > 0)
    return wait < 60_000
      ? "Wait a minute before sending another link."
      : `You've asked for several links. Wait ${Math.ceil(wait / 60_000)} minutes and check your spam folder.`;
  recordHit(VERIFY_RESEND_MINUTE, accountId);
  recordHit(VERIFY_RESEND_HOUR, accountId);
  return null;
}

export async function resendVerification(): Promise<FlowState> {
  const account = await unverifiedAccount();
  if (!account) redirect("/login");
  if (account.emailVerifiedAt) redirect("/");
  const limited = await resendLimited(account.id);
  if (limited) return { ok: false, message: limited };
  const sent = await sendVerificationEmail(account.id);
  return sent.ok ? { ok: true, message: `We sent a new link to ${account.email}.` } : sent;
}

export async function changeSignupEmail(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const account = await unverifiedAccount();
  if (!account) redirect("/login");
  if (account.emailVerifiedAt) redirect("/");
  const email = text(formData, "email").trim();
  // Reuse the sign-up rules for the address alone.
  const check = validateSignUp({
    firstName: "x",
    lastName: "x",
    username: account.username,
    email,
    password: "x".repeat(64),
    confirm: "x".repeat(64),
  });
  if (!check.ok && check.errors.email) return { ok: false, message: check.errors.email };
  if (email.toLowerCase() === account.email.toLowerCase())
    return { ok: false, message: "That's the address we already have." };
  // An address that's taken is refused before the send limit counts it (the sign-up form says the same).
  const other = findAccountByEmail(db, email);
  if (other && other.id !== account.id) return { ok: false, message: "An account with that email already exists." };
  const limited = await resendLimited(account.id);
  if (limited) return { ok: false, message: limited };
  const changed = changeUnverifiedEmail(db, account.id, email);
  if (!changed.ok) return changed;
  revalidatePath("/verify-email");
  const sent = await sendVerificationEmail(account.id);
  return sent.ok ? { ok: true, message: `Address changed. We sent a link to ${email}.` } : sent;
}

async function tokenTriesLeft(): Promise<string | null> {
  const address = await clientAddress();
  const wait = limitedFor(TOKEN_TRIES, address);
  if (wait > 0) return waitText(wait);
  recordHit(TOKEN_TRIES, address);
  return null;
}

/** The button on /verify. Signed in as that account (the usual case): straight into the app. */
export async function confirmEmail(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const limited = await tokenTriesLeft();
  if (limited) return { ok: false, message: limited };
  const used = confirmEmailWithToken(db, text(formData, "token"));
  if (!used)
    return {
      ok: false,
      message: "That link doesn't work any more. It may have been used, replaced by a newer one, or expired.",
    };
  const session = await currentSession();
  revalidatePath("/", "layout");
  if (session?.accountId === used.accountId) redirect("/");
  return { ok: true, message: "Your email is confirmed. Sign in to continue." };
}

/** /forgot-password. The answer is the same whether or not the address has an account. */
export async function requestPasswordReset(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const email = text(formData, "email").trim().toLowerCase();
  const done: FlowState = {
    ok: true,
    message: "If that address belongs to an account, we sent it a link. It expires in 1 hour; check your spam folder.",
  };
  if (!email || email.length > 254) return { ok: false, message: "Enter the email you signed up with." };

  const address = await clientAddress();
  const wait = Math.max(limitedFor(RESET_REQUESTS_IP, address), limitedFor(RESET_REQUESTS_EMAIL, email));
  if (wait > 0) return { ok: false, message: waitText(wait) };
  recordHit(RESET_REQUESTS_IP, address);
  recordHit(RESET_REQUESTS_EMAIL, email);

  const account = findAccountByEmail(db, email);
  if (account && !account.disabledAt) {
    const sent = await sendPasswordResetEmail(account.id);
    // Only a site-wide failure is shown (no email can go out); it says nothing about this address.
    if (!sent.ok && sent.message.startsWith("This site can't send email")) return sent;
  }
  return done;
}

/** /reset-password: a new password from the emailed link. Signs every other browser out, then this one in. */
export async function resetPasswordWithToken(_prev: FlowState, formData: FormData): Promise<FlowState> {
  const limited = await tokenTriesLeft();
  if (limited) return { ok: false, message: limited };
  const token = text(formData, "token");
  const who = peekEmailToken(db, token, "reset");
  if (!who) return { ok: false, message: "That link doesn't work any more. Ask for a new one." };

  const password = text(formData, "password");
  const problem = checkNewPassword(password, text(formData, "confirm"), who.username);
  if (problem) return { ok: false, message: problem };

  const passwordHash = await hashPassword(password);
  const used = consumeEmailToken(db, token, "reset");
  if (!used) return { ok: false, message: "That link doesn't work any more. Ask for a new one." };
  setPassword(db, used.accountId, passwordHash);
  // Getting the email proves the address is theirs.
  markEmailVerified(db, used.accountId);
  await startSession(used.accountId);
  revalidatePath("/", "layout");
  redirect("/");
}
