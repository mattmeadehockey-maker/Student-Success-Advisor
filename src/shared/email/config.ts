/**
 * Email settings, read from the environment. Pure (the environment is passed in), so tests can check it.
 *
 *   RESEND_API_KEY  secret (fly secrets set). Without it, production can't send; development prints links instead.
 *   EMAIL_FROM      who the mail is from, e.g. "Student Success Advisor <no-reply@example.com>". The domain must be
 *                   verified in Resend.
 *   EMAIL_REPLY_TO  optional inbox that replies to lifecycle and academic email go to.
 *   APP_URL         the site's public address, e.g. https://ssadvisor.fly.dev. Links in emails are built from this,
 *                   never from the request's Host header (which a visitor controls).
 */

export interface EmailConfig {
  apiKey: string | null;
  from: string;
  appUrl: string;
  /** Where replies to non-account email go (EMAIL_REPLY_TO), or null for none. */
  replyTo: string | null;
}

type Env = Record<string, string | undefined>;

const read = (env: Env, name: string) => {
  const v = env[name]?.trim();
  return v ? v : null;
};

export const DEV_APP_URL = "http://localhost:3000";
const DEFAULT_FROM = "Student Success Advisor <onboarding@resend.dev>";

export function emailConfig(env: Env = process.env): EmailConfig {
  const appUrl = (read(env, "APP_URL") ?? DEV_APP_URL).replace(/\/+$/, "");
  return {
    apiKey: read(env, "RESEND_API_KEY"),
    from: read(env, "EMAIL_FROM") ?? DEFAULT_FROM,
    appUrl,
    replyTo: read(env, "EMAIL_REPLY_TO"),
  };
}

/** The site's address (scheme and host) from any link into it; falls back to the development address. */
export function appUrlFromLink(link: string): string {
  try {
    return new URL(link).origin;
  } catch {
    return DEV_APP_URL;
  }
}

/** A link into the site, e.g. appLink(cfg, "/verify", { token }). */
export function appLink(cfg: EmailConfig, path: string, query: Record<string, string> = {}): string {
  const url = new URL(path, `${cfg.appUrl}/`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return url.toString();
}
