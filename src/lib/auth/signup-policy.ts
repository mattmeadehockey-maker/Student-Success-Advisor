/**
 * Who may create an account. Decided from the ALLOW_SIGNUPS setting and whether any account exists yet.
 *
 *   first   no account exists: the person setting the app up creates theirs (it takes over the existing data)
 *   invite  the default once an account exists: a one-time invite code is needed
 *   open    ALLOW_SIGNUPS=true: anyone may sign up
 *   closed  ALLOW_SIGNUPS=false: nobody may, invite or not
 */

export type SignupPolicy = "open" | "invite" | "closed";
export type SignupMode = SignupPolicy | "first";

/** Reads ALLOW_SIGNUPS. Anything unrecognised means "invite", the safe middle. */
export function signupPolicy(setting: string | undefined): SignupPolicy {
  const v = (setting ?? "").trim().toLowerCase();
  if (["false", "0", "no", "off", "closed"].includes(v)) return "closed";
  if (["true", "1", "yes", "on", "open"].includes(v)) return "open";
  return "invite";
}

export function signupMode(policy: SignupPolicy, accountCount: number): SignupMode {
  return accountCount === 0 ? "first" : policy;
}
