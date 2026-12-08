import "server-only";

/** Makes a link token and emails it. Shared by sign-up, "send it again", "forgot password" and the Admin page. */

import { appLink, emailConfig } from "@/shared/email/config";
import { sendEmail, type SendResult } from "@/shared/email/send";
import { resetPasswordMessage, verifyEmailMessage } from "@/shared/email/templates";
import { db } from "@/shared/db/client";
import { findAccountById } from "./accounts";
import { createEmailToken } from "./email-tokens";
import { logHealth } from "@/shared/health/log";

/** Sends and notes in the health log whether it worked (the outcome only, never the address). */
export async function sendLogged(source: string, msg: Parameters<typeof sendEmail>[0]): Promise<SendResult> {
  const result = await sendEmail(msg);
  logHealth(db, { kind: "email", ok: result.ok, source, detail: result.ok ? null : result.message });
  return result;
}

export async function sendVerificationEmail(accountId: string): Promise<SendResult> {
  const account = findAccountById(db, accountId);
  if (!account) return { ok: false, message: "No such account." };
  if (account.emailVerifiedAt) return { ok: true };
  const token = createEmailToken(db, { accountId, email: account.email, purpose: "verify" });
  const link = appLink(emailConfig(), "/verify", { token });
  return sendLogged("verify", verifyEmailMessage(account.email, account.username, link));
}

export async function sendPasswordResetEmail(accountId: string): Promise<SendResult> {
  const account = findAccountById(db, accountId);
  if (!account || account.disabledAt) return { ok: false, message: "No such account." };
  const token = createEmailToken(db, { accountId, email: account.email, purpose: "reset" });
  const link = appLink(emailConfig(), "/reset-password", { token });
  return sendLogged("reset", resetPasswordMessage(account.email, account.username, link));
}
