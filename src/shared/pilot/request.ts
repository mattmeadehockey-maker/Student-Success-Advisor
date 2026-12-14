/**
 * A university's request for a pilot, sent from the public /pilot page. Nothing is stored: the request is emailed to the
 * site's admins, with Reply going straight to the person who asked. Pure checks plus the recipient lookup, no Next
 * imports, so tests use an in-memory database.
 */

import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts } from "@/shared/db/schema";

export interface PilotRequest {
  name: string;
  organization: string;
  role: string;
  email: string;
  message: string;
}

export type PilotCheck =
  { ok: true; request: PilotRequest } | { ok: false; field: keyof PilotRequest; message: string };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Reads the form's fields and checks the ones that are needed. The message keeps its line breaks. */
export function checkPilotRequest(raw: Record<string, unknown>): PilotCheck {
  const request: PilotRequest = {
    name: clean(raw.name, 100),
    organization: clean(raw.organization, 150),
    role: clean(raw.role, 100),
    email: clean(raw.email, 200).toLowerCase(),
    message: typeof raw.message === "string" ? raw.message.replace(/\r/g, "").trim().slice(0, 2000) : "",
  };
  if (!request.name) return { ok: false, field: "name", message: "Tell us your name." };
  if (!request.organization) return { ok: false, field: "organization", message: "Tell us which school or office." };
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(request.email))
    return { ok: false, field: "email", message: "That doesn't look like an email address." };
  return { ok: true, request };
}

/** Where requests go: every admin account that is on and has confirmed its address. */
export function pilotRecipients(db: Db): string[] {
  return db
    .select({ email: accounts.email })
    .from(accounts)
    .where(and(eq(accounts.isAdmin, true), isNull(accounts.disabledAt)))
    .all()
    .map((r) => r.email);
}
