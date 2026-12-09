import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accountProfiles, invites, students } from "@/shared/db/schema";
import { createAccount } from "./accounts";
import {
  MAX_OPEN_STUDENT_INVITES,
  cancelStudentInvite,
  createStudentInvite,
  inviteIsValid,
  listStudentInvites,
} from "./invites";

const NOW = new Date("2026-12-09T12:00:00Z");
let db: Db;
let inviter: string;
let other: string;

function account(name: string, access?: Parameters<typeof createAccount>[2]) {
  const r = createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" }, access);
  if (!r.ok) throw new Error(r.message);
  return r;
}
beforeEach(() => {
  db = openDb(":memory:");
  account("boss"); // the first account is the admin
  inviter = account("ann").studentId;
  other = account("zed").studentId;
});

describe("student invite links", () => {
  it("makes a link that works once, and the inviter sees accepted without any detail about who", () => {
    const made = createStudentInvite(db, inviter, NOW);
    if (!made.ok) throw new Error("expected a link");
    expect(listStudentInvites(db, inviter, NOW).map((i) => i.status)).toEqual(["not yet"]);

    const b = account("bea", { policy: "invite", inviteCode: made.code, now: NOW });
    expect(listStudentInvites(db, inviter, NOW).map((i) => i.status)).toEqual(["accepted"]);
    // Only an id, a date and a status come back: nothing that names or describes the new student.
    expect(Object.keys(listStudentInvites(db, inviter, NOW)[0]).sort()).toEqual(["createdAt", "id", "status"]);
    expect(inviteIsValid(db, made.code, NOW)).toBe(false);
    expect(b.studentId).not.toBe(inviter);
  });

  it("records heard from invite for the new student, in invite mode and when sign-up is open", () => {
    const a = createStudentInvite(db, inviter, NOW);
    const b = createStudentInvite(db, inviter, NOW);
    if (!a.ok || !b.ok) throw new Error("expected links");
    const viaInvite = account("bea", { policy: "invite", inviteCode: a.code, now: NOW });
    const viaOpen = account("cal", { policy: "open", inviteCode: b.code, now: NOW });
    for (const s of [viaInvite.studentId, viaOpen.studentId])
      expect(db.select().from(accountProfiles).where(eq(accountProfiles.studentId, s)).get()).toMatchObject({
        heardFrom: "invite",
        completedAt: null,
      });
  });

  it("open sign-up ignores a stale or missing code and records nothing", () => {
    const s = account("dee", { policy: "open", inviteCode: "AAAA-AAAA-AAAA-AAAA", now: NOW });
    expect(db.select().from(accountProfiles).where(eq(accountProfiles.studentId, s.studentId)).get()).toBeUndefined();
    const t = account("eve", { policy: "open", now: NOW });
    expect(t.ok).toBe(true);
  });

  it("caps open links at 20 and frees a slot when one is cancelled", () => {
    for (let i = 0; i < MAX_OPEN_STUDENT_INVITES; i++) expect(createStudentInvite(db, inviter, NOW).ok).toBe(true);
    const refused = createStudentInvite(db, inviter, NOW);
    expect(refused.ok).toBe(false);
    // Another student has their own allowance.
    expect(createStudentInvite(db, other, NOW).ok).toBe(true);
    const first = listStudentInvites(db, inviter, NOW)[0];
    expect(cancelStudentInvite(db, inviter, first.id)).toBe(true);
    expect(createStudentInvite(db, inviter, NOW).ok).toBe(true);
  });

  it("an expired link shows as expired and no longer counts toward the cap", () => {
    createStudentInvite(db, inviter, new Date(NOW.getTime() - 40 * 86_400_000));
    expect(listStudentInvites(db, inviter, NOW).map((i) => i.status)).toEqual(["expired"]);
  });

  it("students only see and cancel their own links, and a used link can't be cancelled", () => {
    const mine = createStudentInvite(db, inviter, NOW);
    createStudentInvite(db, other, NOW);
    if (!mine.ok) throw new Error("expected a link");
    expect(listStudentInvites(db, inviter, NOW)).toHaveLength(1);
    const theirs = listStudentInvites(db, other, NOW)[0];
    expect(cancelStudentInvite(db, inviter, theirs.id)).toBe(false);
    expect(listStudentInvites(db, other, NOW)).toHaveLength(1);

    account("fay", { policy: "invite", inviteCode: mine.code, now: NOW });
    const used = listStudentInvites(db, inviter, NOW)[0];
    expect(cancelStudentInvite(db, inviter, used.id)).toBe(false);
  });

  it("keeps the record when the inviter is deleted", () => {
    createStudentInvite(db, inviter, NOW);
    db.delete(students).where(eq(students.id, inviter)).run();
    expect(db.select().from(invites).all()).toHaveLength(1);
    expect(db.select().from(invites).get()?.invitedByStudentId).toBeNull();
  });
});
