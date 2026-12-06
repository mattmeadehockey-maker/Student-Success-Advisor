"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/shared/db/client";
import { createAccount, findAccountByUsername } from "./accounts";
import { clientAddress } from "./client-ip";
import { decoyHash, hashPassword, verifyPassword } from "./password";
import { limitedFor, recordHit, SIGN_IN_FAILURES, SIGN_UPS, waitText } from "./rate-limit";
import { endSession, startSession } from "./session";
import { signupPolicy } from "./signup-policy";
import { lockedFor, recordFailure, recordSuccess } from "./throttle";
import { validateSignUp, type SignUpField } from "./validate";

export type AuthState = {
  /** A problem with the whole form ("Wrong username or password."). */
  message?: string;
  /** Problems with single fields. */
  fields?: Partial<Record<SignUpField, string>>;
  /** What was typed, so the form can fill itself back in. Never the password. */
  values?: { username: string; email: string };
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
  const input = {
    username: text(formData, "username"),
    email: text(formData, "email"),
    password: text(formData, "password"),
    confirm: text(formData, "confirm"),
  };
  const values = { username: input.username.trim(), email: input.email.trim() };

  // Count every attempt before doing anything costly, so guessing invite codes or making accounts in bulk is slow.
  const address = await clientAddress();
  const wait = limitedFor(SIGN_UPS, address);
  if (wait > 0) return { message: waitText(wait), values };
  recordHit(SIGN_UPS, address);

  const check = validateSignUp(input);
  if (!check.ok) return { fields: check.errors, values };

  const created = createAccount(
    db,
    {
      username: check.value.username,
      email: check.value.email,
      passwordHash: await hashPassword(check.value.password),
    },
    { policy: signupPolicy(process.env.ALLOW_SIGNUPS), inviteCode: text(formData, "invite") },
  );
  if (!created.ok)
    return created.field === "form"
      ? { message: created.message, values }
      : { fields: { [created.field]: created.message }, values };

  await startSession(created.accountId);
  forgetCachedPages();
  redirect("/courses");
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const username = text(formData, "username").trim();
  const password = text(formData, "password");
  const values = { username, email: "" };
  if (!username || !password) return { message: "Enter your username and password.", values };

  const address = await clientAddress();
  const addressWait = limitedFor(SIGN_IN_FAILURES, address);
  if (addressWait > 0) return { message: waitText(addressWait), values };

  const wait = lockedFor(username);
  if (wait > 0)
    return {
      message: `Too many tries. Wait ${Math.ceil(wait / 60_000)} minutes and try again.`,
      values,
    };

  const account = findAccountByUsername(db, username);
  // Check against a decoy when there's no such username, so the two cases take the same time.
  const ok = await verifyPassword(password, account?.passwordHash ?? (await decoyHash()));
  if (!account || !ok) {
    recordFailure(username);
    recordHit(SIGN_IN_FAILURES, address);
    return { message: "Wrong username or password.", values };
  }

  recordSuccess(username);
  await startSession(account.id);
  forgetCachedPages();
  // After an admin reset the person is taken straight to the change-password form.
  redirect(account.mustChangePassword ? "/settings/account" : "/courses");
}

export async function signOut(): Promise<void> {
  await endSession();
  forgetCachedPages();
  redirect("/login");
}
