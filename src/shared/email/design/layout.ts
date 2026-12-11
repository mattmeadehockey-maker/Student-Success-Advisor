/** The shell every email goes in: bronze rule, logo and name, content blocks, and an honest footer. Pure. */

import { renderBlockHtml, renderBlockText, escapeHtml, type Block } from "./blocks";
import { APP_NAME, CARD_WIDTH, COLORS, FONT } from "./tokens";

export interface FooterLink {
  label: string;
  url: string;
}

export interface EmailDoc {
  /** The tab/inbox title (the subject is set separately). */
  title: string;
  /** Hidden preview text (about 90 characters). It should continue the subject, not repeat it. */
  preheader?: string;
  blocks: Block[];
  footer?: {
    /** Why they are getting this, in one sentence. */
    reason: string;
    links?: FooterLink[];
  };
  /** The site's public address (APP_URL), for the logo. */
  appUrl: string;
}

const DARK_CSS = `
@media (prefers-color-scheme: dark) {
  .bg { background:${COLORS.darkPage} !important; }
  .card { background:${COLORS.darkCard} !important; border-color:${COLORS.darkBorder} !important; }
  .fg { color:${COLORS.darkText} !important; }
  .muted, .muted a { color:${COLORS.darkMuted} !important; }
  .fact { background:${COLORS.darkAccent} !important; }
  .primary-text span { color:${COLORS.darkPrimary} !important; }
  .btn { background:${COLORS.darkPrimary} !important; }
  .btn-a { color:${COLORS.darkOnPrimary} !important; }
  .rule { border-top-color:${COLORS.darkPrimary} !important; }
}
@media (max-width:600px) { .wrap { padding:16px 8px !important; } .pad { padding:24px 20px !important; } }`;

export function renderEmail(doc: EmailDoc): { html: string; text: string } {
  const logo = `${doc.appUrl}/icons/icon-192.png`;
  const pre = doc.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${COLORS.page}">${escapeHtml(doc.preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>`
    : "";
  const footerLinks = (doc.footer?.links ?? [])
    .map(
      (l) =>
        `<a href="${escapeHtml(l.url)}" style="color:${COLORS.muted};text-decoration:underline">${escapeHtml(l.label)}</a>`,
    )
    .join(" &middot; ");
  const footer = doc.footer
    ? `<tr><td class="pad" style="padding:0 32px 28px"><hr style="border:0;border-top:1px solid ${COLORS.border};margin:0 0 16px"><p class="muted" style="margin:0 0 8px;font-size:12px;line-height:1.55;font-family:${FONT};color:${COLORS.muted}">${escapeHtml(doc.footer.reason)}</p>${footerLinks ? `<p class="muted" style="margin:0;font-size:12px;line-height:1.55;font-family:${FONT};color:${COLORS.muted}">${footerLinks}</p>` : ""}</td></tr>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHtml(doc.title)}</title><style>${DARK_CSS}</style></head>
<body class="bg" style="margin:0;padding:0;background:${COLORS.page}">${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:${COLORS.page}"><tr><td align="center" class="wrap" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:${CARD_WIDTH}px;background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:14px">
<tr><td class="rule" style="border-top:3px solid ${COLORS.primary};border-radius:14px 14px 0 0;font-size:0;line-height:0;height:0">&nbsp;</td></tr>
<tr><td class="pad" style="padding:28px 32px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><img src="${escapeHtml(logo)}" width="32" height="32" alt="" style="display:block;border-radius:8px"></td><td class="fg" style="font-family:${FONT};font-size:14px;font-weight:600;color:${COLORS.text}">${APP_NAME}</td></tr></table></td></tr>
<tr><td class="pad" style="padding:22px 32px 20px">${doc.blocks.map(renderBlockHtml).join("\n")}</td></tr>
${footer}
</table></td></tr></table></body></html>`;

  const textParts = doc.blocks.map(renderBlockText).filter((s) => s !== "");
  const footText = doc.footer
    ? `\n--\n${doc.footer.reason}${doc.footer.links?.length ? `\n${doc.footer.links.map((l) => `${l.label}: ${l.url}`).join("\n")}` : ""}`
    : "";
  return { html, text: `${textParts.join("\n\n")}\n${footText}\n` };
}
