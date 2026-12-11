/** The footer every non-account email carries: why they got it, and the three ways to get less. */

import type { FooterLink } from "@/shared/email/design/layout";
import type { BuildCtx } from "./types";

export function standardFooter(ctx: BuildCtx, reason: string): { reason: string; links: FooterLink[] } {
  return {
    reason,
    links: [
      { label: "Email settings", url: ctx.settingsLink },
      { label: "Fewer emails", url: ctx.settingsLink },
      { label: "Unsubscribe", url: ctx.settingsLink },
    ],
  };
}
