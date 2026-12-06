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

export function setSignupPolicy(db: Db, policy: SignupPolicy): void {
  db.insert(siteSettings)
    .values({ key: SIGNUP_KEY, value: policy })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: policy, updatedAt: new Date() } })
    .run();
}
