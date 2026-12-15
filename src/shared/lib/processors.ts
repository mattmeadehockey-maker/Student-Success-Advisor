/**
 * The outside services that handle student data, and the one line on what each receives. The privacy notice and the
 * "What's stored" card on Settings → Privacy both render this list, so they stay in step. Add a service here the day it
 * is added to the site (for example a page-analytics provider, idea D9).
 */
export interface Processor {
  name: string;
  /** What it does for the site, as a short phrase ("hosting"). */
  role: string;
  /** What it receives, in one sentence. */
  receives: string;
}

export const PROCESSORS: readonly Processor[] = [
  {
    name: "Fly.io",
    role: "hosting, in the US East region (Newark)",
    receives:
      "Everything the site stores, because the server, the database, your uploaded PDFs and the daily backups all run there.",
  },
  {
    name: "Resend",
    role: "email",
    receives:
      "Your email address and the text of the emails the site sends you: the confirmation and password-reset links, and the study emails you have not turned off.",
  },
  {
    name: "Google Gemini",
    role: "reads your PDFs and writes Advisor answers, with the site's key, your school's, or your own if you add one",
    receives:
      "Your Advisor questions, the grade details and notes needed to answer them, and any PDF you upload. Google's own terms apply to it.",
  },
  {
    name: "Off-site backup storage",
    role: "a second copy of the backups, if the site owner turns it on (Cloudflare R2 or similar)",
    receives:
      "An encrypted copy of the database and uploads. It is encrypted on the server first, so the storage company can't read it.",
  },
];

/** What is kept when a student rates an Advisor answer (idea K1). */
export const RATING_NOTICE =
  "If you rate an Advisor answer with a thumbs up or down, the question and the answer are kept with the rating so the site owner can see what helped and what didn't. They are shown without your name and deleted with your account.";
