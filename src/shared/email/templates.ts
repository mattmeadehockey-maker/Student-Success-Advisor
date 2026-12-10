/** The emails the site sends, each as HTML and plain text. Pure. */

import type { EmailMessage } from "./send";

const APP_NAME = "Student Success Advisor";

/** The logo for the top of each email: a 32px picture with the name beside it (the picture is decorative). */
const LOGO_URL = `${process.env.APP_URL ?? "https://studentsuccessadvisor.com"}/icons/icon-192.png`;
const BRAND_ROW = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="padding-right:10px"><img src="${LOGO_URL}" width="32" height="32" alt="" style="display:block;border-radius:7px"></td><td style="font-size:13px;color:#52525b">${APP_NAME}</td></tr></table>`;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(heading: string, intro: string, button: string, link: string, after: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;border:1px solid #e4e4e7">
<tr><td style="padding:28px">
${BRAND_ROW}
<h1 style="margin:0 0 16px;font-size:20px">${heading}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.5">${intro}</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:bold">${button}</a></p>
<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#52525b">Or paste this address into your browser:<br><span style="word-break:break-all">${escapeHtml(link)}</span></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#52525b">${after}</p>
</td></tr></table></td></tr></table></body></html>`;
}

export function verifyEmailMessage(to: string, username: string, link: string): EmailMessage {
  const name = escapeHtml(username);
  return {
    to,
    subject: `Confirm your email for ${APP_NAME}`,
    html: layout(
      "Confirm your email",
      `Hi ${name}, click the button to confirm this is your address and open your account.`,
      "Confirm email",
      link,
      "The link works once and expires in 24 hours. If you didn't sign up, ignore this email.",
    ),
    text: `Hi ${username},\n\nConfirm your email for ${APP_NAME} by opening this link:\n${link}\n\nThe link works once and expires in 24 hours. If you didn't sign up, ignore this email.`,
  };
}

/** Sent from the Admin page to prove email works. */
export function testEmailMessage(to: string, username: string, link: string): EmailMessage {
  const name = escapeHtml(username);
  return {
    to,
    subject: `Test email from ${APP_NAME}`,
    html: layout(
      "Email is working",
      `Hi ${name}, this is the test email you asked for from the Admin page. If you can read it, sign-up and password-reset emails will arrive too.`,
      "Open the site",
      link,
      "Nothing else to do.",
    ),
    text: `Hi ${username},

This is the test email you asked for from the Admin page. If you can read it, sign-up and password-reset emails will arrive too.
${link}`,
  };
}

export function resetPasswordMessage(to: string, username: string, link: string): EmailMessage {
  const name = escapeHtml(username);
  return {
    to,
    subject: `Reset your ${APP_NAME} password`,
    html: layout(
      "Reset your password",
      `Hi ${name}, someone asked to reset the password for your account (username <b>${name}</b>). Click the button to choose a new one.`,
      "Choose a new password",
      link,
      "The link works once and expires in 1 hour. If you didn't ask for this, ignore this email; your password stays the same.",
    ),
    text: `Hi ${username},\n\nSomeone asked to reset the password for your ${APP_NAME} account (username: ${username}). Choose a new one here:\n${link}\n\nThe link works once and expires in 1 hour. If you didn't ask for this, ignore this email; your password stays the same.`,
  };
}

const pct = (n: number) => `${Math.round(n * 10) / 10}%`;

/** The weekly digest. `d` comes from buildDigest (src/shared/digest); `site` opens the app; `unsubscribe` works without signing in. */
export function digestMessage(
  to: string,
  username: string,
  d: {
    due: { course: string; title: string; when: string }[];
    posted: { course: string; title: string; score: number; outOf: number }[];
    moves: { course: string; from: number | null; to: number; letter: string | null; letterChanged: boolean }[];
  },
  site: string,
  unsubscribe: string,
): EmailMessage {
  const dueLine = (x: (typeof d.due)[number]) => `${x.course}: ${x.title}, ${x.when}`;
  const postedLine = (x: (typeof d.posted)[number]) => `${x.course}: ${x.title}, ${x.score} of ${x.outOf}`;
  const moveLine = (x: (typeof d.moves)[number]) =>
    `${x.course}: ${x.from === null ? "now" : `${pct(x.from)} to`} ${pct(x.to)}${x.letter ? ` (${x.letter})` : ""}${
      x.letterChanged ? ", a new letter" : ""
    }`;
  const sections = [
    { title: "Due this week", lines: d.due.map(dueLine) },
    { title: "New scores", lines: d.posted.map(postedLine) },
    { title: "How your courses moved", lines: d.moves.map(moveLine) },
  ].filter((s) => s.lines.length > 0);

  const html = `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;border:1px solid #e4e4e7">
<tr><td style="padding:28px">
${BRAND_ROW}
<h1 style="margin:0 0 16px;font-size:20px">Your week</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.5">Hi ${escapeHtml(username)}, here is what the week looks like.</p>
${sections
  .map(
    (s) =>
      `<h2 style="margin:16px 0 6px;font-size:15px">${s.title}</h2><ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.6">${s.lines
        .map((l) => `<li>${escapeHtml(l)}</li>`)
        .join("")}</ul>`,
  )
  .join("")}
<p style="margin:24px 0 20px"><a href="${escapeHtml(site)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:bold">Open the Gradebook</a></p>
<p style="margin:0;font-size:13px;line-height:1.5;color:#52525b">You get this once a week because you turned it on. <a href="${escapeHtml(unsubscribe)}" style="color:#52525b">Unsubscribe</a> in one click, no sign-in needed.</p>
</td></tr></table></td></tr></table></body></html>`;

  const text = `Hi ${username},\n\nHere is what the week looks like.\n\n${sections
    .map((s) => `${s.title}\n${s.lines.map((l) => `- ${l}`).join("\n")}`)
    .join(
      "\n\n",
    )}\n\nOpen the Gradebook: ${site}\n\nYou get this once a week because you turned it on. Unsubscribe in one click: ${unsubscribe}`;
  return { to, subject: `Your week in ${APP_NAME}`, html, text };
}
