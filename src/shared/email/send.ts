/**
 * Sends one email through Resend's HTTP API (no SDK needed). The transport can be swapped, so tests record what
 * would be sent instead of sending it.
 *
 * Without RESEND_API_KEY: in development the message is printed to the server console (so the links can be
 * clicked while testing); in production nothing is sent and the caller gets a clear failure. Production never
 * logs a message body, because the links in it sign people in.
 */

import { emailConfig, type EmailConfig } from "./config";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, such as List-Unsubscribe on email that is not about the account. */
  headers?: Record<string, string>;
  /** Replies go here instead of the From address. */
  replyTo?: string;
}

/** `id` is the provider's id for the message when it gives one (the Resend webhook refers to it). */
export type SendResult = { ok: true; id?: string } | { ok: false; message: string };

export type Transport = (msg: EmailMessage, cfg: EmailConfig) => Promise<SendResult>;

const RESEND_URL = "https://api.resend.com/emails";

export const resendTransport: Transport = async (msg, cfg) => {
  try {
    const res = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: cfg.from,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.headers ? { headers: msg.headers } : {}),
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as { id?: unknown } | null;
      return { ok: true, id: typeof body?.id === "string" ? body.id : undefined };
    }
    // Resend explains what went wrong (unverified domain, bad key); log the status and its words, not the message.
    const detail = await res.text().catch(() => "");
    console.error(`[email] Resend refused the message: ${res.status} ${detail.slice(0, 300)}`);
    return { ok: false, message: "The email couldn't be sent. Try again in a few minutes." };
  } catch (err) {
    console.error(`[email] Couldn't reach Resend: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, message: "The email couldn't be sent. Try again in a few minutes." };
  }
};

/** Development only: prints the message so its links can be followed by hand. */
export const consoleTransport: Transport = async (msg) => {
  console.log(`\n[email] To: ${msg.to}\n[email] Subject: ${msg.subject}\n${msg.text}\n`);
  return { ok: true };
};

let override: Transport | null = null;

/** For tests: send through `t` instead (null puts the real one back). */
export function setTransportForTests(t: Transport | null): void {
  override = t;
}

export async function sendEmail(msg: EmailMessage, env: Record<string, string | undefined> = process.env) {
  const cfg = emailConfig(env);
  if (override) return override(msg, cfg);
  if (cfg.apiKey) return resendTransport(msg, cfg);
  if (env.NODE_ENV !== "production") return consoleTransport(msg, cfg);
  console.error("[email] RESEND_API_KEY isn't set, so no email can be sent. Set it with: fly secrets set");
  return { ok: false, message: "This site can't send email right now. Ask the person who runs it." } as SendResult;
}
