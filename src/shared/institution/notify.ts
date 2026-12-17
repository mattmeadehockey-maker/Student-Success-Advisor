import "server-only";

/** Emails to an institution's Administrators about things that need them (restructure plan 7.7, 7.14). */

import { limitedFor, recordHit, type Limit } from "@/shared/auth/rate-limit";
import { sendLogged } from "@/shared/auth/mailer";
import { db } from "@/shared/db/client";
import { appLink, emailConfig } from "@/shared/email/config";
import {
  advisorApprovedMessage,
  advisorWaitingMessage,
  aiKeyFailedMessage,
  ownerActionMessage,
  seatsFullMessage,
} from "@/shared/email/templates";
import { administratorEmails } from "./advisor-join";
import { capacityOf } from "./capacity";
import { listInstitutions } from "./institutions";

const DAY = 24 * 60 * 60_000;
/** One notice per institution per day, so a full house doesn't send an email for every student turned away. */
const SEATS_NOTICE: Limit = { name: "seats-full-notice", max: 1, windowMs: DAY };
const KEY_NOTICE: Limit = { name: "ai-key-failed-notice", max: 1, windowMs: DAY };

const institutionName = (id: string) => listInstitutions(db).find((i) => i.id === id)?.name ?? "your institution";

async function toAdministrators(
  institutionId: string,
  make: (to: string) => ReturnType<typeof seatsFullMessage>,
  source: string,
) {
  for (const to of administratorEmails(db, institutionId)) await sendLogged(source, make(to));
}

export async function notifySeatsFull(institutionId: string): Promise<void> {
  if (limitedFor(SEATS_NOTICE, institutionId) > 0) return;
  recordHit(SEATS_NOTICE, institutionId);
  const link = appLink(emailConfig(), "/institution");
  const name = institutionName(institutionId);
  const used = capacityOf(db, institutionId).used;
  await toAdministrators(institutionId, (to) => seatsFullMessage(to, name, used, link), "seats-full");
}

export async function notifyAdvisorWaiting(institutionId: string, advisorEmail: string): Promise<void> {
  const link = appLink(emailConfig(), "/institution/people");
  const name = institutionName(institutionId);
  await toAdministrators(institutionId, (to) => advisorWaitingMessage(to, name, advisorEmail, link), "advisor-waiting");
}

export async function notifyAdvisorApproved(institutionId: string, advisorEmail: string): Promise<void> {
  const name = institutionName(institutionId);
  await sendLogged("advisor-approved", advisorApprovedMessage(advisorEmail, name, appLink(emailConfig(), "/login")));
}

export async function notifyAiKeyFailed(institutionId: string): Promise<void> {
  if (limitedFor(KEY_NOTICE, institutionId) > 0) return;
  recordHit(KEY_NOTICE, institutionId);
  const link = appLink(emailConfig(), "/institution/settings");
  const name = institutionName(institutionId);
  await toAdministrators(institutionId, (to) => aiKeyFailedMessage(to, name, link), "ai-key-failed");
}

/** The site owner switched off or deleted a student's account: the Administrators are told (not who the student is). */
export async function notifyOwnerAction(institutionId: string, what: string): Promise<void> {
  const name = institutionName(institutionId);
  const link = appLink(emailConfig(), "/institution/settings");
  await toAdministrators(institutionId, (to) => ownerActionMessage(to, name, what, link), "owner-action");
}
