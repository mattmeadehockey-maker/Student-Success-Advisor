/** Shared by every engine email: puts blocks in the brand shell with the standard footer. Pure. */

import type { Block } from "@/shared/email/design/blocks";
import { renderEmail } from "@/shared/email/design/layout";
import { standardFooter } from "./footer";
import type { BuildCtx, BuiltEmail } from "./types";

export function compose(
  ctx: BuildCtx,
  d: { subject: string; preheader: string; blocks: Block[]; reason: string },
): BuiltEmail {
  const { html, text } = renderEmail({
    title: d.subject,
    preheader: d.preheader,
    blocks: d.blocks,
    footer: standardFooter(ctx, d.reason),
    appUrl: ctx.cfg.appUrl,
  });
  return { subject: d.subject, preheader: d.preheader, html, text };
}

/** Cuts a subject to about `max` characters at a word break, with no trailing punctuation. */
export function clip(s: string, max = 50): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1).replace(/\s+\S*$/, "");
  return `${cut.replace(/[\s,;:.\u2013\u2014-]+$/, "")}\u2026`;
}

/** "Thu" style day name in the student's zone. */
export const weekday = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone }).format(d);

export const monthDay = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(d);

/** ISO-style week key "2026-W50" for the student's local date, so "once a week" means once per calendar week. */
export function weekKey(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(now);
  const d = new Date(`${parts}T00:00:00Z`);
  const dayNum = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dayNum + 3); // Thursday of this week decides the year
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(((d.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export const dayKeyIn = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(d);
