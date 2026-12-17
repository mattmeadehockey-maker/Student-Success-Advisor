/**
 * Turns a verified school sign-in into an account. Pure over the database (no cookies, no network).
 *
 * Rules: the sign-in must be from the institution's own directory (checked by verifyIdToken) and the email's domain must be
 * one the institution listed. A known person signs straight in. A new student gets an account covered by the institution, if it
 * has a seat left. Someone in the institution's advisor group becomes an advisor (and takes no seat). A person who already
 * has a password account with the same VERIFIED email is linked to it; an unverified one is refused, so nobody can
 * claim an address they only typed.
 */

import { eq, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import type { Db } from "@/shared/db/connection";
import { accounts, institutions, ssoIdentities, students } from "@/shared/db/schema";
import { addStaff, staffRow } from "../staff";
import { capacityOf } from "../capacity";
import { connectionInfo } from "../connections";
import type { IdClaims } from "./oidc";

/** `newAdvisor`: a first-time advisor, now waiting for an Administrator's approval (D7), who should be told. */
export type SsoResult =
  | { ok: true; accountId: string; created: boolean; newAdvisor?: boolean }
  | { ok: false; message: string };

export const domainsOf = (list: string | null | undefined): string[] =>
  (list ?? "")
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((d) => d.replace(/^@/, ""))
    .filter(Boolean);

export const emailDomain = (email: string) => email.trim().toLowerCase().split("@").pop() ?? "";

/** The institution whose domain list contains this email's domain and that has sign-in saved, or null. */
export function institutionForEmail(db: Db, email: string): { id: string; name: string } | null {
  const domain = emailDomain(email);
  if (!domain) return null;
  for (const s of db.select().from(institutions).all()) {
    if (s.status === "ended" || s.status === "closed" || !domainsOf(s.emailDomains).includes(domain)) continue;
    if (connectionInfo(db, s.id, "sso")?.secretSet) return { id: s.id, name: s.name };
  }
  return null;
}

function freeUsername(db: Db, email: string): string {
  const base = (
    email
      .split("@")[0]
      .replace(/[^a-z0-9._-]/gi, "")
      .slice(0, 24) || "student"
  ).toLowerCase();
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`;
    const taken = db
      .select({ id: accounts.id })
      .from(accounts)
      .where(sql`lower(${accounts.username}) = lower(${candidate})`)
      .get();
    if (!taken) return candidate;
  }
  return `${base}-${randomBytes(3).toString("hex")}`;
}

export function signInWithSso(db: Db, institutionId: string, claims: IdClaims, now: Date = new Date()): SsoResult {
  const institution = db.select().from(institutions).where(eq(institutions.id, institutionId)).get();
  const info = connectionInfo(db, institutionId, "sso");
  if (!institution || institution.status === "ended" || institution.status === "closed" || !info)
    return { ok: false, message: "This institution is not set up for sign-in." };
  if (!domainsOf(institution.emailDomains).includes(emailDomain(claims.email)))
    return { ok: false, message: "That email address does not belong to this institution." };
  const advisorGroup = typeof info.config.advisorGroupId === "string" ? info.config.advisorGroupId : "";
  const isAdvisor = !!advisorGroup && claims.groups.includes(advisorGroup);

  return db.transaction((tx) => {
    let newAdvisor = false;
    const finish = (accountId: string, created: boolean): SsoResult => {
      const acc = tx.select().from(accounts).where(eq(accounts.id, accountId)).get();
      if (!acc || acc.disabledAt)
        return { ok: false, message: "This account is turned off. Contact your advising office." };
      if (isAdvisor) {
        // Staff have no student record: an advisor-group member's account must be a staff account.
        if (acc.role !== "staff")
          return { ok: false, message: "This email already has a student account. Contact your advising office." };
        const row = staffRow(tx as unknown as Db, accountId);
        if (!row || row.institutionId !== institutionId || row.status === "removed") {
          const added = addStaff(tx as unknown as Db, { institutionId, accountId, role: "advisor", status: "pending" });
          if (!added.ok) return { ok: false, message: added.message };
          newAdvisor = true;
        }
      } else if (acc.role === "staff") {
        // A staff member signing in with school sign-in needs an active staff row at this institution.
        const row = staffRow(tx as unknown as Db, accountId);
        if (!row || row.institutionId !== institutionId || row.status !== "active")
          return { ok: false, message: "Your advising office has not given this account access." };
      }
      return { ok: true, accountId, created, newAdvisor };
    };

    const known = tx
      .select()
      .from(ssoIdentities)
      .where(sql`${ssoIdentities.institutionId} = ${institutionId} and ${ssoIdentities.subject} = ${claims.subject}`)
      .get();
    if (known) return finish(known.accountId, false);

    const sameEmail = tx
      .select()
      .from(accounts)
      .where(sql`lower(${accounts.email}) = lower(${claims.email})`)
      .get();
    if (sameEmail) {
      if (!sameEmail.emailVerifiedAt)
        return { ok: false, message: "An account with this email exists but was never confirmed. Contact support." };
      const linked = tx.select().from(ssoIdentities).where(eq(ssoIdentities.accountId, sameEmail.id)).get();
      if (linked) return { ok: false, message: "This account is already linked to another school sign-in." };
      if (isAdvisor && sameEmail.role !== "staff")
        return { ok: false, message: "This email already has a student account. Contact your advising office." };
      if (!isAdvisor && sameEmail.studentId) {
        const st = tx.select().from(students).where(eq(students.id, sameEmail.studentId)).get();
        if (st && st.institutionId !== institutionId) {
          if (st.institutionId) return { ok: false, message: "This account belongs to another institution." };
          if (capacityOf(tx as unknown as Db, institutionId).full)
            return { ok: false, message: "This institution has no seats left. Ask your advising office." };
          tx.update(students).set({ institutionId }).where(eq(students.id, st.id)).run();
        }
      }
      tx.insert(ssoIdentities).values({ institutionId, subject: claims.subject, accountId: sameEmail.id }).run();
      return finish(sameEmail.id, false);
    }

    if (!isAdvisor && capacityOf(tx as unknown as Db, institutionId).full)
      return { ok: false, message: "This institution has no seats left. Ask your advising office." };
    const [first, ...rest] = claims.name.trim().split(/\s+/).filter(Boolean);
    const username = freeUsername(tx as unknown as Db, claims.email);
    if (isAdvisor) {
      // An advisor is a staff account: no student record, no seat.
      const staffId = tx
        .insert(accounts)
        .values({
          role: "staff",
          studentId: null,
          username,
          email: claims.email,
          passwordHash: `sso$none$${randomBytes(8).toString("hex")}`,
          emailVerifiedAt: now,
        })
        .returning({ id: accounts.id })
        .get().id;
      tx.insert(ssoIdentities).values({ institutionId, subject: claims.subject, accountId: staffId }).run();
      return finish(staffId, true);
    }
    const studentId = tx
      .insert(students)
      .values({
        name: claims.name.trim() || username,
        firstName: first ?? null,
        lastName: rest.join(" ") || null,
        institutionId,
      })
      .returning({ id: students.id })
      .get().id;
    const accountId = tx
      .insert(accounts)
      .values({
        studentId,
        username,
        email: claims.email,
        passwordHash: `sso$none$${randomBytes(8).toString("hex")}`,
        emailVerifiedAt: now,
      })
      .returning({ id: accounts.id })
      .get().id;
    tx.insert(ssoIdentities).values({ institutionId, subject: claims.subject, accountId }).run();
    return finish(accountId, true);
  });
}
