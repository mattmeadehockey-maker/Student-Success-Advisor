/** Sample emails for the admin preview page: fixed data, never a real student's. Add each new email kind here. */

import {
  digestMessage,
  resetPasswordMessage,
  testEmailMessage,
  verifyEmailMessage,
  adminAlertMessage,
} from "@/shared/email/templates";
import type { EmailMessage } from "@/shared/email/send";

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
