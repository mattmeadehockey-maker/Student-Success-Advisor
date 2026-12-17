"use server";

import { redirect } from "next/navigation";
import { startSession } from "@/shared/auth/session";
import { clientAddress } from "@/shared/auth/client-ip";
import { hashPassword } from "@/shared/auth/password";
import { limitedFor, recordHit, SIGN_UPS, waitText } from "@/shared/auth/rate-limit";
import { checkNewPassword } from "@/shared/auth/validate";
import { db } from "@/shared/db/client";
import { administratorInviteInfo, joinAsAdministrator } from "./requests";

export type JoinAdminState = { message: string } | null;

/** The Administrator's join form: the emailed code, a password, and a tick for the institution terms. */
export async function joinAdministrator(_prev: JoinAdminState, formData: FormData): Promise<JoinAdminState> {
  const get = (k: string) => (typeof formData.get(k) === "string" ? (formData.get(k) as string) : "");
  const address = await clientAddress();
  const wait = limitedFor(SIGN_UPS, address);
  if (wait > 0) return { message: waitText(wait) };
  recordHit(SIGN_UPS, address);
  const code = get("code");
  const info = administratorInviteInfo(db, code);
  if (!info) return { message: "That invite link isn't valid. It may be used or expired." };
  if (get("terms") !== "yes") return { message: "Tick the box to accept the terms." };
  const problem = checkNewPassword(get("password"), get("confirm"), info.email);
  if (problem) return { message: problem };
  const joined = joinAsAdministrator(db, { code, passwordHash: await hashPassword(get("password")) });
  if (!joined.ok) return { message: joined.message };
  await startSession(joined.accountId);
  redirect("/institution");
}
