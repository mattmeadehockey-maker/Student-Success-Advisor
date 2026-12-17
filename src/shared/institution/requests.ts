/**
 * Requests for access from the public form (restructure plan 7.1) and the Owner's decisions on them, plus the invite that
 * makes an institution's primary Administrator. No Next imports, so tests use an in-memory database.
 */

import { desc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, institutionRequests, institutions, invites } from "@/shared/db/schema";
import { createInvite, hashCode, normalizeCode } from "@/shared/auth/invites";
import { createStaffAccount, freeUsername } from "@/shared/auth/accounts";
import { usernameFromEmail } from "@/shared/auth/validate";
import { and, gt, isNull } from "drizzle-orm";
import { setSeatLimit } from "./capacity";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";

export type InstitutionRequest = typeof institutionRequests.$inferSelect;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export type RequestCheck =
  | { ok: true; value: Omit<typeof institutionRequests.$inferInsert, "id" | "status"> }
  | { ok: false; field: string; message: string };

/** Reads the form's fields. Name, institution and a work email are needed. */
export function checkAccessRequest(raw: Record<string, unknown>): RequestCheck {
  const name = clean(raw.name, 100);
  const institutionName = clean(raw.organization, 150);
  const email = clean(raw.email, 200).toLowerCase();
  if (!name) return { ok: false, field: "name", message: "Tell us your name." };
  if (!institutionName) return { ok: false, field: "organization", message: "Tell us which institution." };
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))
    return { ok: false, field: "email", message: "That doesn't look like an email address." };
  const students = Number(clean(raw.students, 9).replace(/,/g, ""));
  const domain = clean(raw.domain, 100).toLowerCase().replace(/^@/, "") || email.split("@")[1];
  return {
    ok: true,
    value: {
      contactName: name,
      contactEmail: email,
      contactRole: clean(raw.role, 100) || null,
      institutionName,
      emailDomain: domain || null,
      approxStudents: Number.isInteger(students) && students > 0 ? students : null,
      message: typeof raw.message === "string" ? raw.message.replace(/\r/g, "").trim().slice(0, 2000) || null : null,
    },
  };
}

export function saveRequest(db: Db, value: Extract<RequestCheck, { ok: true }>["value"]): string {
  return db.insert(institutionRequests).values(value).returning({ id: institutionRequests.id }).get().id;
}

export function listRequests(db: Db): InstitutionRequest[] {
  return db.select().from(institutionRequests).orderBy(desc(institutionRequests.createdAt)).all();
}

export type DecisionResult = { ok: true; institutionId?: string } | { ok: false; message: string };

/**
 * Approves a new request: makes the institution (a free pilot) with its email domain and seat limit, and links the request.
 * A name that already exists is refused so one institution is never made twice.
 */
export function approveRequest(
  db: Db,
  requestId: string,
  opts: { seatLimit?: number | null } = {},
  now: Date = new Date(),
): DecisionResult {
  return db.transaction((tx) => {
    const t = tx as unknown as Db;
    const req = t.select().from(institutionRequests).where(eq(institutionRequests.id, requestId)).get();
    if (!req) return { ok: false, message: "That request no longer exists." } as const;
    if (req.status !== "new") return { ok: false, message: "That request was already decided." } as const;
    const made = createInstitution(t, req.institutionName);
    if (!made) return { ok: false, message: "An institution with that name already exists." } as const;
    if (req.emailDomain)
      t.update(institutions).set({ emailDomains: req.emailDomain }).where(eq(institutions.id, made.id)).run();
    const seats = opts.seatLimit === undefined ? req.approxStudents : opts.seatLimit;
    if (seats) setSeatLimit(t, made.id, seats);
    t.update(institutions).set({ licenseStartsAt: now }).where(eq(institutions.id, made.id)).run();
    t.update(institutionRequests)
      .set({ status: "approved", institutionId: made.id, decidedAt: now })
      .where(eq(institutionRequests.id, requestId))
      .run();
    return { ok: true, institutionId: made.id } as const;
  });
}

export function declineRequest(db: Db, requestId: string, note: string, now: Date = new Date()): DecisionResult {
  const done = db
    .update(institutionRequests)
    .set({ status: "declined", declineNote: note.trim().slice(0, 500) || null, decidedAt: now })
    .where(and(eq(institutionRequests.id, requestId), eq(institutionRequests.status, "new")))
    .returning({ id: institutionRequests.id })
    .get();
  return done ? { ok: true } : { ok: false, message: "That request was already decided, or is gone." };
}

export const ADMIN_INVITE_DAYS = 14;

/** A 14-day, one-use invite for an Administrator of the institution (the primary one unless `primary` is false). */
export function createAdministratorInvite(
  db: Db,
  input: { institutionId: string; email: string; primary?: boolean; now?: Date },
): { code: string; expiresAt: Date } {
  const made = createInvite(db, {
    label: `Administrator: ${input.email}`.slice(0, 60),
    days: ADMIN_INVITE_DAYS,
    now: input.now,
    institutionId: input.institutionId,
  });
  db.update(invites)
    .set({ role: "administrator", isPrimary: input.primary ?? true, email: input.email.trim().toLowerCase() })
    .where(eq(invites.codeHash, hashCode(made.code)))
    .run();
  return made;
}

/** What an Administrator invite is for, if the code is valid right now (for the join page). */
export function administratorInviteInfo(
  db: Db,
  code: string,
  now: Date = new Date(),
): { institutionName: string; email: string; primary: boolean } | null {
  if (normalizeCode(code).length !== 16) return null;
  const row = db
    .select({ name: institutions.name, email: invites.email, primary: invites.isPrimary })
    .from(invites)
    .innerJoin(institutions, eq(institutions.id, invites.institutionId))
    .where(
      and(
        eq(invites.codeHash, hashCode(code)),
        eq(invites.role, "administrator"),
        isNull(invites.usedAt),
        gt(invites.expiresAt, now),
      ),
    )
    .get();
  return row ? { institutionName: row.name, email: row.email ?? "", primary: row.primary } : null;
}

export type JoinResult = { ok: true; accountId: string } | { ok: false; message: string };

/**
 * Spends an Administrator invite and makes the staff account (email and password) with its Administrator row. The email
 * is the one the invite was sent to, so it counts as confirmed. One transaction: a failure leaves the invite unspent.
 */
export function joinAsAdministrator(
  db: Db,
  input: { code: string; passwordHash: string },
  now: Date = new Date(),
): JoinResult {
  try {
    return db.transaction((tx) => joinInTransaction(tx as unknown as Db, input, now));
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Something went wrong. Try again." };
  }
}

function joinInTransaction(t: Db, input: { code: string; passwordHash: string }, now: Date): JoinResult {
  {
    const info = administratorInviteInfo(t, input.code, now);
    if (!info || !info.email)
      return { ok: false, message: "That invite link isn't valid. It may be used or expired." } as const;
    const spent = t
      .update(invites)
      .set({ usedAt: now })
      .where(and(eq(invites.codeHash, hashCode(input.code)), isNull(invites.usedAt)))
      .returning({ id: invites.id, institutionId: invites.institutionId, primary: invites.isPrimary })
      .get();
    if (!spent?.institutionId) return { ok: false, message: "That invite link was just used." } as const;
    if (t.select({ id: accounts.id }).from(accounts).where(eq(accounts.email, info.email)).get())
      return {
        ok: false,
        message: "An account with that email already exists. Ask us to send the invite to another address.",
      } as const;
    const made = createStaffAccount(
      t,
      {
        username: freeUsername(t, usernameFromEmail(info.email)),
        email: info.email,
        passwordHash: input.passwordHash,
        verified: true,
      },
      now,
    );
    if (!made.ok) return { ok: false, message: made.message } as const;
    const added = addStaff(
      t,
      { institutionId: spent.institutionId, accountId: made.accountId, role: "administrator", primary: spent.primary },
      now,
    );
    if (!added.ok) {
      // Roll the whole thing back (the invite stays unspent) by throwing; the caller sees the message.
      throw new Error(added.message);
    }
    t.update(invites).set({ usedByAccountId: made.accountId }).where(eq(invites.id, spent.id)).run();
    return { ok: true, accountId: made.accountId } as const;
  }
}
