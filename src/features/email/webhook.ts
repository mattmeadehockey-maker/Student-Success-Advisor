/**
 * Resend's delivery webhook: a hard bounce or a spam complaint puts the address on the suppression list and, for a
 * complaint, unsubscribes that student from everything. Signed with Svix (https://docs.svix.com/receiving/verifying-payloads/how-manual),
 * checked here by hand so no new dependency is needed. No Next imports.
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, emailSends } from "@/shared/db/schema";
import { unsubscribeStudents } from "./preferences";
import { suppress } from "./store";

const TOLERANCE_MS = 5 * 60_000;

export interface SvixHeaders {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
}

/** True when the body was signed by Resend with this webhook secret ("whsec_...") and is recent. */
export function verifySvix(secret: string, h: SvixHeaders, body: string, now: Date = new Date()): boolean {
  if (!h.id || !h.timestamp || !h.signature) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now.getTime() - ts * 1000) > TOLERANCE_MS) return false;
  let key: Buffer;
  try {
    key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  } catch {
    return false;
  }
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${body}`).digest();
  // The header holds one or more "v1,<base64>" signatures separated by spaces.
  for (const part of h.signature.split(" ")) {
    const [version, sig] = part.split(",");
    if (version !== "v1" || !sig) continue;
    const got = Buffer.from(sig, "base64");
    if (got.length === expected.length && timingSafeEqual(got, expected)) return true;
  }
  return false;
}

export interface ResendEvent {
  type?: string;
  data?: { email_id?: string; to?: string[] | string; bounce?: { type?: string } };
}

/** Applies one event. Returns what it did, for the log line and the tests. */
export function handleResendEvent(
  db: Db,
  ev: ResendEvent,
  now: Date = new Date(),
): "bounced" | "complained" | "ignored" {
  const kind = ev.type === "email.complained" ? "complained" : ev.type === "email.bounced" ? "bounced" : null;
  if (!kind) return "ignored";
  // A soft bounce (full mailbox, temporary trouble) is not a reason to stop writing to someone.
  if (kind === "bounced" && ev.data?.bounce?.type && ev.data.bounce.type.toLowerCase() !== "permanent")
    return "ignored";
  const to = (Array.isArray(ev.data?.to) ? ev.data.to : ev.data?.to ? [ev.data.to] : []).map((a) => a.toLowerCase());
  const studentIds: string[] = [];
  for (const address of to) {
    suppress(db, address, kind === "complained" ? "complaint" : "bounce");
    const row = db
      .select({ id: sql<string>`${accounts.studentId}` })
      .from(accounts)
      .where(sql`lower(${accounts.email}) = ${address}`)
      .get();
    if (row && kind === "complained") studentIds.push(row.id);
  }
  unsubscribeStudents(db, studentIds, now);
  if (ev.data?.email_id)
    db.update(emailSends).set({ status: kind }).where(eq(emailSends.resendId, ev.data.email_id)).run();
  return kind;
}
