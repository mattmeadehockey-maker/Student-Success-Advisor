/**
 * An advisor asking to join an institution, and the Administrator's decision (restructure plan 7.3). The address must be on the
 * institution's email domain; the account waits as `pending` until an Administrator approves it. No Next imports.
 */

import { and, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, institutions, institutionStaff } from "@/shared/db/schema";
import { createStaffAccount, freeUsername } from "@/shared/auth/accounts";
import { usernameFromEmail } from "@/shared/auth/validate";
import { domainsOf, emailDomain } from "./sso/identity";
import { addStaff, listStaff, staffRow } from "./staff";
import { recordActivity } from "./activity";

export type AdvisorJoinResult =
  { ok: true; accountId: string } | { ok: false; field: "email" | "name"; message: string };

/** Whether an address is on one of the institution's email domains. */
export function onInstitutionDomain(db: Db, institutionId: string, email: string): boolean {
  const row = db
    .select({ d: institutions.emailDomains, status: institutions.status })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .get();
  return !!row && (row.status === "pilot" || row.status === "licensed") && domainsOf(row.d).includes(emailDomain(email));
}

/** Makes the staff account (email not yet confirmed) and its pending Advisor row, in one step. */
export function requestAdvisorAccess(
  db: Db,
  input: { institutionId: string; email: string; passwordHash: string; title?: string },
  now: Date = new Date(),
): AdvisorJoinResult {
  const email = input.email.trim().toLowerCase();
  if (!onInstitutionDomain(db, input.institutionId, email))
    return { ok: false, field: "email", message: "Use your institution email address. This one isn't on its list." };
  return db.transaction((tx) => {
    const t = tx as unknown as Db;
    const made = createStaffAccount(
      t,
      { username: freeUsername(t, usernameFromEmail(email)), email, passwordHash: input.passwordHash },
      now,
    );
    if (!made.ok) return { ok: false, field: "email", message: made.message } as const;
    const added = addStaff(
      t,
      {
        institutionId: input.institutionId,
        accountId: made.accountId,
        role: "advisor",
        status: "pending",
        title: input.title,
      },
      now,
    );
    if (!added.ok) throw new Error(added.message);
    return { ok: true, accountId: made.accountId } as const;
  });
}

/** Staff waiting for approval, oldest first. */
export const pendingStaff = (db: Db, institutionId: string) =>
  listStaff(db, institutionId).filter((s) => s.status === "pending");

export type DecisionResult = { ok: true; email: string; username: string } | { ok: false; message: string };

/** Approves a pending staff member of this institution. Only a row that is still pending changes. */
export function approveStaff(
  db: Db,
  institutionId: string,
  accountId: string,
  by: string,
  now = new Date(),
): DecisionResult {
  const done = db
    .update(institutionStaff)
    .set({ status: "active", approvedByAccountId: by, approvedAt: now })
    .where(
      and(
        eq(institutionStaff.accountId, accountId),
        eq(institutionStaff.institutionId, institutionId),
        eq(institutionStaff.status, "pending"),
      ),
    )
    .returning({ id: institutionStaff.accountId })
    .get();
  if (!done) return { ok: false, message: "That request was already handled." };
  const a = db
    .select({ email: accounts.email, username: accounts.username })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get()!;
  recordActivity(db, { institutionId, accountId: by, kind: "approval", text: `Approved ${a.email}` }, now);
  return { ok: true, ...a };
}

/** Declines a pending request: the row is removed and so is the account, which has nothing else on it. */
export function declineStaff(db: Db, institutionId: string, accountId: string): DecisionResult {
  const row = staffRow(db, accountId);
  if (!row || row.institutionId !== institutionId || row.status !== "pending")
    return { ok: false, message: "That request was already handled." };
  const a = db
    .select({ email: accounts.email, username: accounts.username })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get()!;
  db.delete(accounts).where(eq(accounts.id, accountId)).run(); // nothing else is on it; the staff row goes with it
  return { ok: true, ...a };
}

/** Active Administrators' email addresses (who gets the institution's notices). */
export function administratorEmails(db: Db, institutionId: string): string[] {
  return listStaff(db, institutionId, "administrator")
    .filter((s) => s.status === "active")
    .map((s) => s.email);
}
