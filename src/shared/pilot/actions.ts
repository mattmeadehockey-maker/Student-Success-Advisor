"use server";

/** The /pilot form: checks it, slows floods, and emails the request to the site's admins. */

import { clientAddress } from "@/shared/auth/client-ip";
import { limitedFor, PILOT_REQUESTS, recordHit, waitText } from "@/shared/auth/rate-limit";
import { sendLogged } from "@/shared/auth/mailer";
import { db } from "@/shared/db/client";
import { emailConfig } from "@/shared/email/config";
import { pilotRequestMessage } from "@/shared/email/templates";
import { checkAccessRequest, saveRequest } from "@/shared/institution/requests";
import { checkPilotRequest, pilotRecipients } from "./request";

export type PilotState = { ok: boolean; message: string; field?: string } | null;

export async function requestPilot(_prev: PilotState, formData: FormData): Promise<PilotState> {
  // A hidden field real visitors never fill in: a bot that does gets the same "sent" answer and nothing is sent.
  if (typeof formData.get("website") === "string" && (formData.get("website") as string).trim() !== "")
    return { ok: true, message: "Thanks. We'll be in touch." };
  const ip = await clientAddress();
  const wait = limitedFor(PILOT_REQUESTS, ip);
  if (wait > 0) return { ok: false, message: waitText(wait) };
  const checked = checkPilotRequest(Object.fromEntries(formData));
  if (!checked.ok) return { ok: false, message: checked.message, field: checked.field };
  recordHit(PILOT_REQUESTS, ip);
  // Kept in the database first, so the Owner's Requests page has it even if the email fails.
  const stored = checkAccessRequest(Object.fromEntries(formData));
  if (stored.ok) saveRequest(db, stored.value);
  const to = pilotRecipients(db);
  if (to.length === 0) return { ok: false, message: "We couldn't send that right now. Please try again later." };
  const siteUrl = emailConfig().appUrl;
  const results = await Promise.all(
    to.map((address) => sendLogged("pilot", pilotRequestMessage(address, checked.request, siteUrl))),
  );
  if (!results.some((r) => r.ok))
    return { ok: false, message: "We couldn't send that right now. Please try again in a few minutes." };
  return { ok: true, message: "Thanks. We'll be in touch." };
}
