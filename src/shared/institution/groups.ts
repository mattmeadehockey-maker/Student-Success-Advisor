/** Specialty groups of students and their liaisons (restructure plan 7.12). No Next imports. */

import { and, asc, count, eq, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { accounts, institutionStaff, studentGroupMembers, studentGroups, students } from "@/shared/db/schema";

export type Result = { ok: true } | { ok: false; message: string };

export function createGroup(
  db: Db,
  institutionId: string,
  name: string,
  liaison?: string | null,
): Result & { id?: string } {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 60);
  if (!clean) return { ok: false, message: "Give the group a name." };
  const exists = db
    .select({ id: studentGroups.id })
    .from(studentGroups)
    .where(and(eq(studentGroups.institutionId, institutionId), sql`lower(${studentGroups.name}) = lower(${clean})`))
    .get();
  if (exists) return { ok: false, message: "A group with that name already exists." };
  if (liaison && !isAdvisorOf(db, liaison, institutionId))
    return { ok: false, message: "The liaison must be an active advisor here." };
  const id = db
    .insert(studentGroups)
    .values({ institutionId, name: clean, liaisonAccountId: liaison || null })
    .returning({ id: studentGroups.id })
    .get().id;
  return { ok: true, id };
}

function isAdvisorOf(db: Db, accountId: string, institutionId: string): boolean {
  return !!db
    .select({ a: institutionStaff.accountId })
    .from(institutionStaff)
    .where(
      and(
        eq(institutionStaff.accountId, accountId),
        eq(institutionStaff.institutionId, institutionId),
        eq(institutionStaff.status, "active"),
        eq(institutionStaff.advises, true),
      ),
    )
    .get();
}

export function setLiaison(db: Db, institutionId: string, groupId: string, liaison: string | null): Result {
  if (liaison && !isAdvisorOf(db, liaison, institutionId))
    return { ok: false, message: "The liaison must be an active advisor here." };
  const done = db
    .update(studentGroups)
    .set({ liaisonAccountId: liaison })
    .where(and(eq(studentGroups.id, groupId), eq(studentGroups.institutionId, institutionId)))
    .returning({ id: studentGroups.id })
    .get();
  return done ? { ok: true } : { ok: false, message: "That group no longer exists." };
}

export function deleteGroup(db: Db, institutionId: string, groupId: string): void {
  db.delete(studentGroups)
    .where(and(eq(studentGroups.id, groupId), eq(studentGroups.institutionId, institutionId)))
    .run();
}

export function addMember(db: Db, institutionId: string, groupId: string, studentId: string): Result {
  const g = db
    .select({ i: studentGroups.institutionId })
    .from(studentGroups)
    .where(eq(studentGroups.id, groupId))
    .get();
  const s = db.select({ i: students.institutionId }).from(students).where(eq(students.id, studentId)).get();
  if (!g || g.i !== institutionId) return { ok: false, message: "That group no longer exists." };
  if (!s || s.i !== institutionId) return { ok: false, message: "That student isn't in your institution." };
  db.insert(studentGroupMembers).values({ groupId, studentId }).onConflictDoNothing().run();
  return { ok: true };
}

export function removeMember(db: Db, institutionId: string, groupId: string, studentId: string): void {
  const g = db
    .select({ i: studentGroups.institutionId })
    .from(studentGroups)
    .where(eq(studentGroups.id, groupId))
    .get();
  if (g?.i !== institutionId) return;
  db.delete(studentGroupMembers)
    .where(and(eq(studentGroupMembers.groupId, groupId), eq(studentGroupMembers.studentId, studentId)))
    .run();
}

export interface GroupRow {
  id: string;
  name: string;
  liaisonAccountId: string | null;
  liaison: string | null;
  members: number;
}

export function listGroups(db: Db, institutionId: string): GroupRow[] {
  const rows = db
    .select({
      id: studentGroups.id,
      name: studentGroups.name,
      liaisonAccountId: studentGroups.liaisonAccountId,
      liaison: accounts.email,
    })
    .from(studentGroups)
    .leftJoin(accounts, eq(accounts.id, studentGroups.liaisonAccountId))
    .where(eq(studentGroups.institutionId, institutionId))
    .orderBy(asc(studentGroups.name))
    .all();
  const counts = new Map(
    db
      .select({ g: studentGroupMembers.groupId, n: count() })
      .from(studentGroupMembers)
      .innerJoin(studentGroups, eq(studentGroups.id, studentGroupMembers.groupId))
      .where(eq(studentGroups.institutionId, institutionId))
      .groupBy(studentGroupMembers.groupId)
      .all()
      .map((r) => [r.g, r.n]),
  );
  return rows.map((r) => ({ ...r, members: counts.get(r.id) ?? 0 }));
}

export const groupMemberIds = (db: Db, groupId: string): string[] =>
  db
    .select({ s: studentGroupMembers.studentId })
    .from(studentGroupMembers)
    .where(eq(studentGroupMembers.groupId, groupId))
    .all()
    .map((r) => r.s);

/** The group names each student is in (for chips, and for the student's own Privacy page). */
export function groupNamesByStudent(db: Db, institutionId: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const r of db
    .select({ s: studentGroupMembers.studentId, n: studentGroups.name })
    .from(studentGroupMembers)
    .innerJoin(studentGroups, eq(studentGroups.id, studentGroupMembers.groupId))
    .where(eq(studentGroups.institutionId, institutionId))
    .orderBy(asc(studentGroups.name))
    .all())
    out.set(r.s, [...(out.get(r.s) ?? []), r.n]);
  return out;
}

export function groupsOfStudent(db: Db, studentId: string): string[] {
  return db
    .select({ n: studentGroups.name })
    .from(studentGroupMembers)
    .innerJoin(studentGroups, eq(studentGroups.id, studentGroupMembers.groupId))
    .where(eq(studentGroupMembers.studentId, studentId))
    .orderBy(asc(studentGroups.name))
    .all()
    .map((r) => r.n);
}

export const isLiaison = (db: Db, accountId: string, groupId: string): boolean =>
  !!db
    .select({ id: studentGroups.id })
    .from(studentGroups)
    .where(and(eq(studentGroups.id, groupId), eq(studentGroups.liaisonAccountId, accountId)))
    .get();
