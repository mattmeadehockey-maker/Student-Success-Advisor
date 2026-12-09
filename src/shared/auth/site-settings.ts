/**
 * Settings an admin changes on the Admin page (stored in `site_settings`), so they take effect without a
 * redeploy. For sign-ups the stored choice wins; until an admin picks one, ALLOW_SIGNUPS decides.
 * No Next imports, so tests run it on an in-memory database.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { siteSettings } from "@/shared/db/schema";
import { signupPolicy, type SignupPolicy } from "./signup-policy";

const SIGNUP_KEY = "signup_mode";
const MONITOR_KEY = "monitor_url";
const POLICIES: readonly SignupPolicy[] = ["open", "invite", "closed"];

export const isSignupPolicy = (v: unknown): v is SignupPolicy =>
  typeof v === "string" && (POLICIES as readonly string[]).includes(v);

function readSetting(db: Db, key: string): string | null {
  return (
    db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, key)).get()?.value ?? null
  );
}

/** Who may sign up now: the admin's choice, else the ALLOW_SIGNUPS setting. */
export function currentSignupPolicy(db: Db, envSetting: string | undefined = process.env.ALLOW_SIGNUPS): SignupPolicy {
  const stored = readSetting(db, SIGNUP_KEY);
  return isSignupPolicy(stored) ? stored : signupPolicy(envSetting);
}

/** Whether the admin has picked a mode (otherwise the environment's applies). */
export function signupPolicyIsStored(db: Db): boolean {
  return isSignupPolicy(readSetting(db, SIGNUP_KEY));
}

/** The owner's link to their external uptime monitor's page (https only), or null when none is saved. */
export function monitorLink(db: Db): string | null {
  const v = readSetting(db, MONITOR_KEY);
  return v && checkMonitorLink(v).ok ? v : null;
}

export type MonitorLinkCheck = { ok: true; url: string | null } | { ok: false; message: string };

/** Checks a pasted monitor link: empty clears it, anything else must be a plain https address. */
export function checkMonitorLink(input: string): MonitorLinkCheck {
  const raw = input.trim();
  if (!raw) return { ok: true, url: null };
  if (raw.length > 300) return { ok: false, message: "That link is too long." };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, message: "That doesn't look like a web address. Paste the full link, starting with https://." };
  }
  if (url.protocol !== "https:") return { ok: false, message: "Use an https:// link." };
  if (url.username || url.password) return { ok: false, message: "Leave any username or password out of the link." };
  return { ok: true, url: url.toString() };
}

export function setMonitorLink(db: Db, url: string | null): void {
  if (url === null) {
    db.delete(siteSettings).where(eq(siteSettings.key, MONITOR_KEY)).run();
    return;
  }
  db.insert(siteSettings)
    .values({ key: MONITOR_KEY, value: url })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: url, updatedAt: new Date() } })
    .run();
}

export function setSignupPolicy(db: Db, policy: SignupPolicy): void {
  db.insert(siteSettings)
    .values({ key: SIGNUP_KEY, value: policy })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: policy, updatedAt: new Date() } })
    .run();
}
