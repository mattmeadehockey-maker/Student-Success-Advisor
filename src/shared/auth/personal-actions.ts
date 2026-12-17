"use server";

import { revalidatePath } from "next/cache";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import { personalEmailConfirmMessage, personalSigninMessage } from "@/shared/email/templates";
import { clientAddress } from "./client-ip";
import { sendLogged } from "./mailer";
import { personalSigninToken, removePersonalEmail, setPersonalEmail } from "./personal-email";
import { limitedFor, recordHit, RESET_REQUESTS_EMAIL, RESET_REQUESTS_IP, waitText } from "./rate-limit";

export type PersonalState = { ok: boolean; message: string } | null;
const text = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

/** Settings → You: save a personal email and send the confirmation link to it. */
export async function savePersonalEmail(_p: PersonalState, fd: FormData): Promise<PersonalState> {
  const student = await getCurrentStudent();
  const acc = db.$client.prepare("select id from accounts where student_id = ?").get(student.id) as
    { id: string } | undefined;
  if (!acc) return { ok: false, message: "Not available here." };
  const r = setPersonalEmail(db, acc.id, text(fd, "email"));
  if (!r.ok) return r;
  const email = text(fd, "email").trim().toLowerCase();
  await sendLogged(
    "personal-verify",
    personalEmailConfirmMessage(email, appLink(emailConfig(), "/verify-personal", { token: r.token })),
  );
  revalidatePath("/settings/account");
  return { ok: true, message: `We sent a confirmation link to ${email}.` };
}

export async function clearPersonalEmail(): Promise<void> {
  const student = await getCurrentStudent();
  const acc = db.$client.prepare("select id from accounts where student_id = ?").get(student.id) as
    { id: string } | undefined;
  if (acc) removePersonalEmail(db, acc.id);
  revalidatePath("/settings/account");
}

/** "Can't use your school sign-in?": the same calm answer whether or not the address is known. */
export async function requestPersonalSignin(_p: PersonalState, fd: FormData): Promise<PersonalState> {
  const email = text(fd, "email").trim().toLowerCase();
  const address = await clientAddress();
  const wait = Math.max(limitedFor(RESET_REQUESTS_IP, address), limitedFor(RESET_REQUESTS_EMAIL, email));
  if (wait > 0) return { ok: false, message: waitText(wait) };
  recordHit(RESET_REQUESTS_IP, address);
  recordHit(RESET_REQUESTS_EMAIL, email);
  const t = personalSigninToken(db, email);
  if (t)
    await sendLogged(
      "personal-signin",
      personalSigninMessage(t.email, appLink(emailConfig(), "/signin/personal/use", { token: t.token })),
    );
  return {
    ok: true,
    message: "If that is a confirmed personal email, we sent a sign-in link. It works once for 15 minutes.",
  };
}
