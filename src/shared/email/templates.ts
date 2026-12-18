/** The emails the site sends, each as HTML and plain text, built from the shared design (./design). Pure. */

import { appUrlFromLink } from "./config";
import { renderEmail, type EmailDoc, type FooterLink } from "./design/layout";
import { APP_NAME } from "./design/tokens";
import type { EmailMessage } from "./send";

const SERVICE_REASON = `You're getting this because this address was used with ${APP_NAME}.`;

function build(to: string, subject: string, doc: Omit<EmailDoc, "title" | "appUrl">, siteLink: string): EmailMessage {
  const { html, text } = renderEmail({ ...doc, title: subject, appUrl: appUrlFromLink(siteLink) });
  return { to, subject, html, text };
}

export function verifyEmailMessage(to: string, username: string, link: string): EmailMessage {
  return build(
    to,
    `Confirm your email for ${APP_NAME}`,
    {
      preheader: "One click and your account is ready.",
      blocks: [
        { t: "heading", text: "Confirm your email" },
        { t: "p", text: `Hi ${username}, click the button to confirm this is your address and open your account.` },
        { t: "button", label: "Confirm email", url: link },
        { t: "link", url: link },
        { t: "note", text: "The link works once and expires in 24 hours. If you didn't sign up, ignore this email." },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

/** Sent from the Admin page to prove email works. */
export function testEmailMessage(to: string, username: string, link: string): EmailMessage {
  return build(
    to,
    `Test email from ${APP_NAME}`,
    {
      preheader: "If you can read this, sign-up and password-reset emails will arrive too.",
      blocks: [
        { t: "heading", text: "Email is working" },
        {
          t: "p",
          text: `Hi ${username}, this is the test email you asked for from the Admin page. If you can read it, sign-up and password-reset emails will arrive too.`,
        },
        { t: "button", label: "Open the site", url: link },
        { t: "note", text: "Nothing else to do." },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

export function resetPasswordMessage(to: string, username: string, link: string): EmailMessage {
  return build(
    to,
    `Reset your ${APP_NAME} password`,
    {
      preheader: "The link works once and expires in 1 hour.",
      blocks: [
        { t: "heading", text: "Reset your password" },
        {
          t: "p",
          text: `Hi ${username}, someone asked to reset the password for your account (username **${username}**). Click the button to choose a new one.`,
        },
        { t: "button", label: "Choose a new password", url: link },
        { t: "link", url: link },
        {
          t: "note",
          text: "The link works once and expires in 1 hour. If you didn't ask for this, ignore this email; your password stays the same.",
        },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

const pct = (n: number) => `${n.toFixed(2)}%`;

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
  extraFooterLinks: FooterLink[] = [],
): EmailMessage {
  const blocks: EmailDoc["blocks"] = [
    { t: "heading", text: "Your week" },
    { t: "p", text: `Hi ${username}, here is what the week looks like.` },
  ];
  if (d.due.length)
    blocks.push(
      { t: "section", text: "Due this week" },
      {
        t: "facts",
        max: 6,
        items: d.due.map((x) => ({ label: x.course, detail: x.title, value: x.when })),
        moreText: `and ${Math.max(0, d.due.length - 6)} more in your Gradebook`,
      },
    );
  if (d.posted.length)
    blocks.push(
      { t: "section", text: "New scores" },
      {
        t: "facts",
        max: 6,
        items: d.posted.map((x) => ({ label: x.course, detail: x.title, value: `${x.score} of ${x.outOf}` })),
      },
    );
  if (d.moves.length)
    blocks.push(
      { t: "section", text: "How your courses moved" },
      {
        t: "facts",
        max: 6,
        items: d.moves.map((x) => ({
          label: x.course,
          detail: `${x.from === null ? "now" : `${pct(x.from)} to`} ${pct(x.to)}${x.letterChanged ? ", a new letter" : ""}`,
          value: x.letter ?? undefined,
        })),
      },
    );
  blocks.push({ t: "button", label: "Open the Gradebook", url: site });
  return build(
    to,
    `Your week in ${APP_NAME}`,
    {
      preheader: [
        d.due.length ? `${d.due.length} due` : null,
        d.posted.length ? `${d.posted.length} new score${d.posted.length === 1 ? "" : "s"}` : null,
        d.moves.length ? `${d.moves.length} course${d.moves.length === 1 ? "" : "s"} moved` : null,
      ]
        .filter(Boolean)
        .join(", "),
      blocks,
      footer: {
        reason: "You get this once a week because you turned it on.",
        links: [...extraFooterLinks, { label: "Change how often or unsubscribe", url: unsubscribe }],
      },
    },
    site,
  );
}

/** The email to admins when something on the site needs attention. */
export function adminAlertMessage(
  to: string,
  items: { label: string; headline: string; hint: string }[],
  siteUrl: string,
): EmailMessage {
  return build(
    to,
    `Needs attention: ${items.map((t) => t.label).join(", ")}`,
    {
      preheader: items.map((t) => t.headline).join("; "),
      blocks: [
        { t: "heading", text: "Something needs attention" },
        { t: "facts", max: 5, items: items.map((t) => ({ label: t.label, detail: `${t.headline}. ${t.hint}` })) },
        { t: "button", label: "Open the Admin page", url: `${siteUrl}/owner` },
      ],
      footer: { reason: "You get this because you are an admin of this site. At most one email per problem per day." },
    },
    siteUrl,
  );
}

/** A university's pilot request, sent to the site's admins. Reply goes to the person who asked. */
export function pilotRequestMessage(
  to: string,
  req: { name: string; organization: string; role: string; email: string; message: string },
  siteUrl: string,
): EmailMessage {
  const msg = build(
    to,
    `Pilot request: ${req.organization}`,
    {
      preheader: `${req.name} (${req.role || "no role given"}) asked about a pilot.`,
      blocks: [
        { t: "heading", text: "A school asked about a pilot" },
        {
          t: "facts",
          max: 5,
          items: [
            { label: "Name", detail: req.name },
            { label: "School or office", detail: req.organization },
            { label: "Role", detail: req.role || "not given" },
            { label: "Email", detail: req.email },
          ],
        },
        ...(req.message ? [{ t: "p" as const, text: req.message }] : []),
        { t: "note", text: "Reply to this email to answer them directly." },
      ],
      footer: { reason: "You get this because you are an admin of this site." },
    },
    siteUrl,
  );
  return { ...msg, replyTo: req.email };
}

/** The invite for an institution's Administrator: a link, good for 14 days, one use. */
export function administratorInviteMessage(to: string, institutionName: string, link: string): EmailMessage {
  return build(
    to,
    `Set up ${institutionName} on ${APP_NAME}`,
    {
      preheader: "Your invite works once and expires in 14 days.",
      blocks: [
        { t: "heading", text: `Set up ${institutionName}` },
        {
          t: "p",
          text: `You've been invited to run **${institutionName}** on ${APP_NAME}: your advisors, your students and their assignments. Open the link to create your account.`,
        },
        { t: "button", label: "Create your account", url: link },
        { t: "link", url: link },
        {
          t: "note",
          text: "The link works once and expires in 14 days. If you weren't expecting it, ignore this email.",
        },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

/** To an institution's Administrators: someone is waiting to be approved as an advisor. */
export function advisorWaitingMessage(
  to: string,
  institutionName: string,
  advisorEmail: string,
  link: string,
): EmailMessage {
  return build(
    to,
    `An advisor is waiting for approval at ${institutionName}`,
    {
      preheader: `${advisorEmail} asked to join as an advisor.`,
      blocks: [
        { t: "heading", text: "An advisor is waiting" },
        {
          t: "p",
          text: `**${advisorEmail}** asked to join ${institutionName} as an advisor. Approve or decline under People.`,
        },
        { t: "button", label: "Review the request", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: "You get this because you are an Administrator of this institution." },
    },
    link,
  );
}

/** To an advisor: the Administrator approved the account. */
export function advisorApprovedMessage(to: string, institutionName: string, link: string): EmailMessage {
  return build(
    to,
    `You're approved at ${institutionName}`,
    {
      preheader: "You can sign in now.",
      blocks: [
        { t: "heading", text: "You're approved" },
        {
          t: "p",
          text: `An administrator at **${institutionName}** approved your account. Sign in to see your students.`,
        },
        { t: "button", label: "Sign in", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

/** To an institution's Administrators: a student could not join because every seat is taken. */
export function seatsFullMessage(to: string, institutionName: string, used: number, link: string): EmailMessage {
  return build(
    to,
    `${institutionName} has no seats left`,
    {
      preheader: "A student was turned away. Ask for more seats.",
      blocks: [
        { t: "heading", text: "No seats left" },
        {
          t: "p",
          text: `All ${used} seats at **${institutionName}** are in use, and a student just tried to join. Ask for more seats from the Overview page.`,
        },
        { t: "button", label: "Open the Overview", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: "You get this because you are an Administrator of this institution." },
    },
    link,
  );
}

/** To an institution's Administrators: the AI key stopped working, so the Advisor is paused for students. */
export function aiKeyFailedMessage(to: string, institutionName: string, link: string): EmailMessage {
  return build(
    to,
    `The Advisor is paused for ${institutionName}`,
    {
      preheader: "The AI key stopped working.",
      blocks: [
        { t: "heading", text: "The Advisor is paused" },
        {
          t: "p",
          text: `Google refused ${institutionName}'s AI key (revoked, billing off, or out of quota), so the Advisor is paused for your students. Add a working key to turn it back on.`,
        },
        { t: "button", label: "Fix the AI key", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: "You get this because you are an Administrator of this institution." },
    },
    link,
  );
}

/** To the Owner: an institution's Administrator asked for more seats. */
export function seatRequestMessage(
  to: string,
  institutionName: string,
  used: number,
  limit: number | null,
  link: string,
): EmailMessage {
  return build(
    to,
    `More seats requested: ${institutionName}`,
    {
      preheader: `${used} of ${limit ?? "no limit"} seats used.`,
      blocks: [
        { t: "heading", text: "More seats requested" },
        {
          t: "p",
          text: `An Administrator at **${institutionName}** asked for more seats. They use ${used} of ${limit ?? "an unlimited number"}.`,
        },
        { t: "button", label: "Open institutions", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: "You get this because you are an admin of this site." },
    },
    link,
  );
}

/** To everyone at an institution when its license ends (and as the day 7, 21 and 28 reminders). */
export function licenseEndingMessage(
  to: string,
  input: { institutionName: string; endsOn: string; exportLink: string; reminder: boolean; settingsLink: string },
): EmailMessage {
  return build(
    to,
    input.reminder
      ? `Reminder: download your data before ${input.endsOn}`
      : `${input.institutionName}'s license ends on ${input.endsOn}`,
    {
      preheader: `Download your data before ${input.endsOn}.`,
      blocks: [
        {
          t: "heading",
          text: input.reminder ? "Have you downloaded your data?" : "Your institution's license is ending",
        },
        {
          t: "p",
          text: `**${input.institutionName}**'s license ends on **${input.endsOn}**. After that date your account and everything in it is deleted. Download your data before then. The link below works until ${input.endsOn} and does not need you to sign in.`,
        },
        { t: "button", label: "Download my data", url: input.exportLink },
        { t: "link", url: input.exportLink },
        {
          t: "note",
          text: "Your school account may close before then. Add a personal email in Settings so you can still sign in to download.",
        },
        { t: "link", url: input.settingsLink },
      ],
      footer: { reason: SERVICE_REASON },
    },
    input.exportLink,
  );
}

/** To a student marked as having left: their seat is freed and the account closes in 30 days. */
export function studentLeftMessage(
  to: string,
  institutionName: string,
  deleteOn: string,
  exportLink: string,
): EmailMessage {
  return build(
    to,
    `You've left ${institutionName} on ${APP_NAME}`,
    {
      preheader: `Download your data by ${deleteOn}.`,
      blocks: [
        { t: "heading", text: "Download your data" },
        {
          t: "p",
          text: `You've left **${institutionName}** on ${APP_NAME}. Your account closes on **${deleteOn}**. Download your data by then.`,
        },
        { t: "button", label: "Download my data", url: exportLink },
        { t: "link", url: exportLink },
      ],
      footer: { reason: SERVICE_REASON },
    },
    exportLink,
  );
}

/** To a student in the 30 days before they graduate, or when that date moves (`changed`). About their account only. */
export function graduationNoticeMessage(
  to: string,
  input: {
    institutionName: string;
    graduatesOn: string;
    closesOn: string;
    changed: boolean;
    exportLink: string;
    settingsLink: string;
  },
): EmailMessage {
  return build(
    to,
    input.changed
      ? `Your graduation date changed to ${input.graduatesOn}`
      : `You graduate on ${input.graduatesOn}: keep a copy of your data`,
    {
      preheader: `Your account closes on ${input.closesOn}.`,
      blocks: [
        { t: "heading", text: input.changed ? "Your graduation date changed" : "Keep a copy of your data" },
        {
          t: "p",
          text: input.changed
            ? `**${input.institutionName}** now shows your graduation as **${input.graduatesOn}**. Your account closes 30 days after that, on **${input.closesOn}**.`
            : `**${input.institutionName}** shows you graduating on **${input.graduatesOn}**. Your school account closes 30 days after that, on **${input.closesOn}**. Add a personal email in Settings and download your data before then.`,
        },
        { t: "button", label: "Download my data", url: input.exportLink },
        { t: "link", url: input.exportLink },
        { t: "link", url: input.settingsLink },
      ],
      footer: { reason: SERVICE_REASON },
    },
    input.exportLink,
  );
}

export function personalEmailConfirmMessage(to: string, link: string): EmailMessage {
  return build(
    to,
    `Confirm your personal email on ${APP_NAME}`,
    {
      preheader: "So you can still reach your data after you leave school.",
      blocks: [
        { t: "heading", text: "Confirm your personal email" },
        {
          t: "p",
          text: "We use this address only to get you back into your account, and to send export and closing notices. Never marketing.",
        },
        { t: "button", label: "Confirm this email", url: link },
        { t: "link", url: link },
        { t: "note", text: "The link works once and expires in 24 hours." },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

export function personalSigninMessage(to: string, link: string): EmailMessage {
  return build(
    to,
    `Your sign-in link for ${APP_NAME}`,
    {
      preheader: "It works once and expires in 15 minutes.",
      blocks: [
        { t: "heading", text: "Sign in" },
        { t: "p", text: "Click the button to sign in to your account. If you didn't ask for this, ignore this email." },
        { t: "button", label: "Sign in", url: link },
        { t: "link", url: link },
        { t: "note", text: "The link works once and expires in 15 minutes." },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}

/** To an institution's Administrators: the site owner switched off, switched on or deleted one student's account. */
export function ownerActionMessage(to: string, institutionName: string, what: string, link: string): EmailMessage {
  return build(
    to,
    `A student account at ${institutionName} was ${what}`,
    {
      preheader: "Recorded in your institution's activity record.",
      blocks: [
        { t: "heading", text: `A student account was ${what}` },
        {
          t: "p",
          text: `Student Success Advisor's owner ${what} one student account at **${institutionName}**. This is recorded in your institution's activity record. Reply to this email if you want to know why.`,
        },
        { t: "button", label: "See the activity record", url: link },
        { t: "link", url: link },
      ],
      footer: { reason: SERVICE_REASON },
    },
    link,
  );
}
