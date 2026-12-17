/**
 * Staff at an institution: Advisors and Administrators (restructure plan, section 5.3). A staff account belongs to exactly one
 * institution (rule R4: `account_id` is the primary key), has no student record (rule R1, a CHECK on `accounts`), and an
 * institution has at most one primary Administrator (rule R7, a partial unique index). No Next imports, so tests use an
 * in-memory database.
 */

import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, institutions, institutionStaff } from "@/shared/db/schema";
import type { Institution } from "./institutions";

export type StaffRole = "advisor" | "administrator";
export type StaffStatus = "pending" | "active" | "removed";

export interface StaffMember {
  accountId: string;
  institutionId: string;
  role: StaffRole;
  isPrimary: boolean;
  advises: boolean;
  status: StaffStatus;
  title: string | null;
}

export type AddStaffResult = { ok: true } | { ok: false; message: string };

/**
 * Makes a staff account part of an institution. The account must be a staff account. One institution per account: adding
 * an account that already works at another institution is refused (move it by removing it first). A new Administrator
 * is a co-Administrator unless `primary` is set, and the institution may have only one primary.
 */
export function addStaff(
  db: Db,
  input: {
    institutionId: string;
    accountId: string;
    role: StaffRole;
    primary?: boolean;
    advises?: boolean;
    title?: string | null;
    status?: StaffStatus;
    approvedByAccountId?: string | null;
  },
  now: Date = new Date(),
): AddStaffResult {
  const account = db.select({ role: accounts.role }).from(accounts).where(eq(accounts.id, input.accountId)).get();
  if (!account) return { ok: false, message: "That account does not exist." };
  if (account.role !== "staff") return { ok: false, message: "Students can't be made staff." };
  const existing = db.select().from(institutionStaff).where(eq(institutionStaff.accountId, input.accountId)).get();
  if (existing && existing.institutionId !== input.institutionId && existing.status !== "removed")
    return { ok: false, message: "That person already works at another institution." };
  if (input.primary && input.role !== "administrator")
    return { ok: false, message: "Only an Administrator can be the primary one." };
  if (input.primary) {
    const other = db
      .select({ accountId: institutionStaff.accountId })
      .from(institutionStaff)
      .where(
        and(
          eq(institutionStaff.institutionId, input.institutionId),
          eq(institutionStaff.isPrimary, true),
          eq(institutionStaff.status, "active"),
        ),
      )
      .get();
    if (other && other.accountId !== input.accountId)
      return { ok: false, message: "This institution already has a primary Administrator." };
  }
  const status = input.status ?? "active";
  const values = {
    institutionId: input.institutionId,
    role: input.role,
    isPrimary: input.primary ?? false,
    advises: input.role === "advisor" ? true : (input.advises ?? false),
    status,
    title: input.title ?? null,
    approvedByAccountId: input.approvedByAccountId ?? null,
    approvedAt: status === "active" ? now : null,
  };
  db.insert(institutionStaff)
    .values({ accountId: input.accountId, ...values })
    .onConflictDoUpdate({ target: institutionStaff.accountId, set: values })
    .run();
  return { ok: true };
}

/** Takes someone off an institution's staff (the account stays, with no access). */
export function removeStaff(db: Db, accountId: string): void {
  db.update(institutionStaff)
    .set({ status: "removed", isPrimary: false })
    .where(eq(institutionStaff.accountId, accountId))
    .run();
}

/** The staff row for an account, or null. */
export function staffRow(db: Db, accountId: string): StaffMember | null {
  const r = db.select().from(institutionStaff).where(eq(institutionStaff.accountId, accountId)).get();
  return r ? { ...r } : null;
}

/** An institution's staff (not the removed), with their sign-in names, for the Owner pages. */
export function listStaff(
  db: Db,
  institutionId: string,
  role?: StaffRole,
): (StaffMember & { username: string; email: string })[] {
  const rows = db
    .select({ staff: institutionStaff, username: accounts.username, email: accounts.email })
    .from(institutionStaff)
    .innerJoin(accounts, eq(institutionStaff.accountId, accounts.id))
    .where(eq(institutionStaff.institutionId, institutionId))
    .orderBy(asc(accounts.username))
    .all();
  return rows
    .filter((r) => r.staff.status !== "removed" && (!role || r.staff.role === role))
    .map((r) => ({ ...r.staff, username: r.username, email: r.email }));
}

/**
 * The institution this account works at while it may work there: an active staff row, and a license that has not ended.
 * (The data agreement gate, which decides whether student data is shown, is checked separately by advisorInstitutionFor.)
 */
export function staffInstitutionFor(
  db: Db,
  accountId: string,
): { institution: Institution; staff: StaffMember } | null {
  const row = db
    .select({ staff: institutionStaff, institution: institutions })
    .from(institutionStaff)
    .innerJoin(institutions, eq(institutionStaff.institutionId, institutions.id))
    .where(eq(institutionStaff.accountId, accountId))
    .get();
  if (!row || row.institution.status === "ended" || row.institution.status === "closed") return null;
  return { institution: row.institution, staff: { ...row.staff } };
}
