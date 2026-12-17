"use server";

import { redirect } from "next/navigation";
import { clientAddress } from "@/shared/auth/client-ip";
import { hashPassword } from "@/shared/auth/password";
import { limitedFor, recordHit, SIGN_UPS, waitText } from "@/shared/auth/rate-limit";
import { startSession } from "@/shared/auth/session";
import { validateEmailSignUp } from "@/shared/auth/validate";
import { sendVerificationEmail } from "@/shared/auth/mailer";
import { db } from "@/shared/db/client";
import { requestAdvisorAccess } from "./advisor-join";
import { joinInfo } from "./join";
import { notifyAdvisorWaiting } from "./notify";

export type AdvisorJoinState = { message: string; field?: "email" | "password" } | null;

/** An advisor's sign-up: an email on the institution's domain and a password. They wait for approval after confirming the email. */
export async function joinAsAdvisor(_prev: AdvisorJoinState, formData: FormData): Promise<AdvisorJoinState> {
  const get = (k: string) => (typeof formData.get(k) === "string" ? (formData.get(k) as string) : "");
  const address = await clientAddress();
  const wait = limitedFor(SIGN_UPS, address);
  if (wait > 0) return { message: waitText(wait) };
  recordHit(SIGN_UPS, address);
  const info = joinInfo(db, get("institutionId"));
  if (!info) return { message: "This link is not active. Ask your administrator for a new one." };
  const check = validateEmailSignUp({ email: get("email"), password: get("password") });
  if (!check.ok) {
    const [field, message] = Object.entries(check.errors)[0] ?? ["email", "Check the form."];
    return { message: message as string, field: field === "password" ? "password" : "email" };
  }
  const made = requestAdvisorAccess(db, {
    institutionId: info.id,
    email: check.value.email,
    passwordHash: await hashPassword(check.value.password),
  });
  if (!made.ok) return { message: made.message, field: "email" };
  await startSession(made.accountId);
  await sendVerificationEmail(made.accountId);
  await notifyAdvisorWaiting(info.id, check.value.email.toLowerCase());
  redirect("/verify-email");
}
