/**
 * The building blocks of every email. Content is written once as blocks and rendered to both HTML and plain text, so
 * the plain-text version is always complete. Pure; no Next imports.
 */

import { COLORS, FONT } from "./tokens";

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Escapes, then turns **word** into bold. (Text only: no other markup gets through.) */
const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1");

export interface Fact {
  /** Bold lead, such as a course code. */
  label: string;
  /** The sentence about it. */
  detail: string;
  /** A short value on the right, such as a due date or "B to B+". */
  value?: string;
}

export type Block =
  | { t: "heading"; text: string }
  | { t: "p"; text: string }
  | { t: "section"; text: string }
  | { t: "facts"; items: Fact[]; max?: number; moreText?: string }
  | { t: "list"; lines: string[] }
  | { t: "button"; label: string; url: string }
  | { t: "note"; text: string }
  | { t: "link"; url: string };

const P = `margin:0 0 16px;font-size:15px;line-height:1.55;font-family:${FONT}`;

function factsHtml(items: Fact[], max: number, moreText?: string): string {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  const rows = shown
    .map(
      (f) =>
        `<tr><td class="fact" style="padding:0 0 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="fact" style="background:${COLORS.accent};border-radius:10px"><tr><td style="padding:12px 14px;font-family:${FONT};font-size:14px;line-height:1.45" class="fg"><b>${inline(f.label)}</b><br><span class="muted" style="color:${COLORS.muted}">${inline(f.detail)}</span></td>${
          f.value
            ? `<td align="right" valign="top" style="padding:12px 14px;font-family:${FONT};font-size:13px;font-weight:600;white-space:nowrap" class="primary-text"><span style="color:${COLORS.primary}">${inline(f.value)}</span></td>`
            : ""
        }</tr></table></td></tr>`,
    )
    .join("");
  const more =
    rest > 0
      ? `<tr><td class="muted" style="padding:2px 0 0;font-family:${FONT};font-size:13px;color:${COLORS.muted}">${inline(moreText ?? `and ${rest} more`)}</td></tr>`
      : "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows}${more}</table>`;
}

export function renderBlockHtml(b: Block): string {
  switch (b.t) {
    case "heading":
      return `<h1 class="fg" style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:600;font-family:${FONT};color:${COLORS.text}">${inline(b.text)}</h1>`;
    case "p":
      return `<p class="fg" style="${P};color:${COLORS.text}">${inline(b.text)}</p>`;
    case "section":
      return `<h2 class="muted" style="margin:20px 0 8px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;font-family:${FONT};color:${COLORS.muted}">${inline(b.text)}</h2>`;
    case "facts":
      return factsHtml(b.items, b.max ?? 3, b.moreText);
    case "list":
      return `<ul class="fg" style="margin:0 0 20px;padding-left:20px;font-size:14px;line-height:1.7;font-family:${FONT};color:${COLORS.text}">${b.lines.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`;
    case "button":
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr><td class="btn" align="center" bgcolor="${COLORS.primary}" style="background:${COLORS.primary};border-radius:10px"><a class="btn-a" href="${escapeHtml(b.url)}" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:18px;color:${COLORS.onPrimary};text-decoration:none;border-radius:10px">${inline(b.label)}</a></td></tr></table>`;
    case "note":
      return `<p class="muted" style="margin:0 0 12px;font-size:13px;line-height:1.55;font-family:${FONT};color:${COLORS.muted}">${inline(b.text)}</p>`;
    case "link":
      return `<p class="muted" style="margin:0 0 12px;font-size:12px;line-height:1.5;font-family:${FONT};color:${COLORS.muted}">If the button doesn't work, paste this address into your browser:<br><span style="word-break:break-all">${escapeHtml(b.url)}</span></p>`;
  }
}

export function renderBlockText(b: Block): string {
  switch (b.t) {
    case "heading":
      return plain(b.text).toUpperCase();
    case "p":
    case "note":
      return plain(b.text);
    case "section":
      return plain(b.text).toUpperCase();
    case "facts": {
      const shown = b.items.slice(0, b.max ?? 3);
      const rest = b.items.length - shown.length;
      const lines = shown.map((f) => `- ${plain(f.label)}: ${plain(f.detail)}${f.value ? ` (${plain(f.value)})` : ""}`);
      if (rest > 0) lines.push(plain(b.moreText ?? `and ${rest} more`));
      return lines.join("\n");
    }
    case "list":
      return b.lines.map((l) => `- ${plain(l)}`).join("\n");
    case "button":
      return `${plain(b.label)}: ${b.url}`;
    case "link":
      return "";
  }
}
