/** Sample emails for the admin preview page: fixed data, never a real student's. Add each new email kind here. */

import {
  digestMessage,
  resetPasswordMessage,
  testEmailMessage,
  verifyEmailMessage,
  adminAlertMessage,
} from "@/shared/email/templates";
import type { EmailMessage } from "@/shared/email/send";
import { appLink, emailConfig } from "@/shared/email/config";
import type { BuildCtx, BuiltEmail } from "./types";
import {
  renderAnnouncement,
  renderCanvasBroken,
  renderDeadlineHeadsUp,
  renderGradeMoved,
  renderSemesterRecap,
  renderSemesterStart,
  renderSetupNudge,
  renderSyllabusReview,
  renderWeeklyRecap,
  renderWelcome,
  renderWinback,
} from "./emails";

const SAMPLE_DAY = new Date("2026-12-11T15:00:00Z");

/** A BuildCtx for sample emails: links point at the site, nothing is tracked. */
function sampleCtx(site: string): BuildCtx {
  const cfg = emailConfig({ APP_URL: site });
  const token = "ab".repeat(24);
  return {
    to: "sam@example.com",
    firstName: "Sam",
    cfg,
    token,
    settingsLink: appLink(cfg, "/unsubscribe", { t: token }),
    link: (path, query) => appLink(cfg, path, query),
  };
}

const asMessage = (b: BuiltEmail | null): EmailMessage => {
  if (!b) throw new Error("sample email came out empty");
  return { to: "sam@example.com", subject: b.subject, html: b.html, text: b.text };
};

const SAMPLE_DIGEST = {
  due: [
    { course: "CHEM 201", title: "Lab report 4", when: "Thu, Dec 11" },
    { course: "FIN 310", title: "Problem set 9", when: "Fri, Dec 12" },
    { course: "MKT 200", title: "Case write-up", when: "Sun, Dec 14" },
  ],
  posted: [{ course: "FIN 310", title: "Midterm", score: 88, outOf: 100 }],
  moves: [{ course: "FIN 310", from: 86.2, to: 88.4, letter: "B+", letterChanged: true }],
  empty: false,
};
const SAMPLE_DEADLINE = {
  id: "a1",
  courseId: "c1",
  course: "CHEM 201",
  title: "Midterm exam",
  dueAt: new Date(SAMPLE_DAY.getTime() + 36 * 3_600_000),
  exam: true,
  share: 25,
  needed: { kind: "needs" as const, percent: 83.2, label: "B+", goal: true },
};

export type PreviewBuilder = (site: string) => EmailMessage;

export const PREVIEWS: Record<string, { label: string; build: PreviewBuilder }> = {
  verify: {
    label: "Confirm your email",
    build: (site) => verifyEmailMessage("sam@example.com", "sam", `${site}/verify?token=example`),
  },
  reset: {
    label: "Reset your password",
    build: (site) => resetPasswordMessage("sam@example.com", "sam", `${site}/reset-password?token=example`),
  },
  test: { label: "Admin test email", build: (site) => testEmailMessage("sam@example.com", "sam", site) },
  digest: {
    label: "Weekly recap (current digest)",
    build: (site) =>
      digestMessage(
        "sam@example.com",
        "Sam",
        {
          due: [
            { course: "CHEM 201", title: "Lab report 4", when: "Thu, Dec 11" },
            { course: "FIN 310", title: "Problem set 9", when: "Fri, Dec 12" },
            { course: "MKT 200", title: "Case write-up", when: "Sun, Dec 14" },
          ],
          posted: [{ course: "FIN 310", title: "Midterm", score: 88, outOf: 100 }],
          moves: [{ course: "FIN 310", from: 86.2, to: 88.4, letter: "B+", letterChanged: true }],
        },
        `${site}/gradebook`,
        `${site}/unsubscribe?t=example`,
      ),
  },
  recap: {
    label: "Weekly recap (new)",
    build: (site) =>
      asMessage(
        renderWeeklyRecap(
          sampleCtx(site),
          SAMPLE_DIGEST,
          "A busy one: 4 things due. Start with CHEM 201 Lab report 4, which is due first.",
        ),
      ),
  },
  welcome: { label: "Welcome", build: (site) => asMessage(renderWelcome(sampleCtx(site))) },
  "setup-nudge": {
    label: "Finish setting up",
    build: (site) => asMessage(renderSetupNudge(sampleCtx(site), { step: "School site", done: 1, total: 5 })),
  },
  "syllabus-review": {
    label: "Syllabus ready to review",
    build: (site) => asMessage(renderSyllabusReview(sampleCtx(site), { docId: "d1", name: "CHEM201-syllabus.pdf" })),
  },
  "canvas-broken": {
    label: "Canvas connection problem",
    build: (site) =>
      asMessage(
        renderCanvasBroken(sampleCtx(site), { since: new Date("2026-12-03T12:00:00Z"), timeZone: "America/New_York" }),
      ),
  },
  "deadline-heads-up": {
    label: "Deadline heads-up",
    build: (site) =>
      asMessage(renderDeadlineHeadsUp(sampleCtx(site), { items: [SAMPLE_DEADLINE], timeZone: "America/New_York" })),
  },
  "grade-moved": {
    label: "Grade changed",
    build: (site) =>
      asMessage(
        renderGradeMoved(sampleCtx(site), {
          moves: [{ courseId: "c1", code: "FIN 310", from: "B", to: "B+", up: true }],
        }),
      ),
  },
  winback: {
    label: "What changed while you were away",
    build: (site) => asMessage(renderWinback(sampleCtx(site), { digest: SAMPLE_DIGEST, daysAway: 16 })),
  },
  "semester-start": {
    label: "New semester",
    build: (site) => asMessage(renderSemesterStart(sampleCtx(site), { term: "Spring 2027" })),
  },
  "semester-recap": {
    label: "Semester recap",
    build: (site) =>
      asMessage(
        renderSemesterRecap(sampleCtx(site), {
          name: "Fall 2026",
          gpa: 3.52,
          best: { code: "FIN 310", letter: "A-" },
          courses: 5,
          credits: 15,
        }),
      ),
  },
  announcement: {
    label: "Product news (sample)",
    build: (site) =>
      asMessage(
        renderAnnouncement(sampleCtx(site), {
          subject: "The Advisor now knows your syllabi",
          preheader: "Ask about weights, drops and what you need on the final.",
          body: "The Advisor can now read your syllabi, so it answers with your own course's weights and rules.\n\nTry asking what you need on the final.",
          ctaLabel: "Ask the Advisor",
          ctaPath: "/",
        }),
      ),
  },
  "admin-alert": {
    label: "Admin alert",
    build: (site) =>
      adminAlertMessage(
        "admin@example.com",
        [{ label: "Backups", headline: "No backup in 2 days", hint: "Check the Backups tile on the Admin page" }],
        site,
      ),
  },
};
