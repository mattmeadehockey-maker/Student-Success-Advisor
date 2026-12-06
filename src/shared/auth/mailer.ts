import "server-only";

/** Makes a link token and emails it. Shared by sign-up, "send it again", "forgot password" and the Admin page. */

import { appLink, emailConfig } from "@/shared/email/config";
import { sendEmail, type SendResult } from "@/shared/email/send";
import { resetPasswordMessage, verifyEmailMessage } from "@/shared/email/templates";
import { db } from "@/shared/db/client";
import { findAccountById } from "./accounts";
import { createEmailToken } from "./email-tokens";

export async function sendVerificationEmail(accountId: string): Promise<SendResult> {
  const account = findAccountById(db, accountId);
  if (!account) return { ok: false, message: "No such account." };
  if (account.emailVerifiedAt) return { ok: true };
  const token = createEmailToken(db, { accountId, email: account.email, purpose: "verify" });
  const link = appLink(emailConfig(), "/verify", { token });
  return sendEmail(verifyEmailMessage(account.email, account.username, link));
}

export async function sendPasswordResetEmail(accountId: string): Promise<SendResult> {
  const account = findAccountById(db, accountId);
  if (!account || account.disabledAt) return { ok: false, message: "No such account." };
  const token = createEmailToken(db, { accountId, email: account.email, purpose: "reset" });
  const link = appLink(emailConfig(), "/reset-password", { token });
  return sendEmail(resetPasswordMessage(account.email, account.username, link));
}
