/** The emails the site sends, each as HTML and plain text. Pure. */

import type { EmailMessage } from "./send";

const APP_NAME = "Student Success Advisor";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(heading: string, intro: string, button: string, link: string, after: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:8px;border:1px solid #e4e4e7">
<tr><td style="padding:28px">
<p style="margin:0 0 4px;font-size:13px;color:#52525b">${APP_NAME}</p>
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
