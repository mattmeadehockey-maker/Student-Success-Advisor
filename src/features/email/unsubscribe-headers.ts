/** The headers Gmail and Yahoo require on bulk email: one-click unsubscribe (RFC 8058). No Next imports. */

import { appLink, type EmailConfig } from "@/shared/email/config";

/** The page where a student can pick how much email they get without signing in. */
export const emailSettingsLink = (cfg: EmailConfig, token: string) => appLink(cfg, "/unsubscribe", { t: token });

/** The address a mail app POSTs to for a one-click unsubscribe (no page, no sign-in). */
export const oneClickLink = (cfg: EmailConfig, token: string) => appLink(cfg, "/unsubscribe/one-click", { t: token });

export function listUnsubscribeHeaders(cfg: EmailConfig, token: string): Record<string, string> {
  return {
    "List-Unsubscribe": `<${oneClickLink(cfg, token)}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}
