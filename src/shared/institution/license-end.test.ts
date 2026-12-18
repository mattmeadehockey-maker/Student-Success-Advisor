import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { accounts, announcements, institutions, students } from "@/shared/db/schema";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { peekEmailToken } from "@/shared/auth/email-tokens";
import {
  confirmPersonalEmail,
  consumePersonalSignin,
  personalSigninToken,
  setPersonalEmail,
} from "@/shared/auth/personal-email";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { assignStudent, advises } from "./assignments";
import { sendAnnouncement } from "./announcements";
import { addTask } from "./tasks";
import { recordActivity } from "./activity";
import { capacityOf, setSeatLimit } from "./capacity";
import {
  cancelClosing,
  deleteDue,
  dueReminders,
  exportLinkToken,
  markLeft,
  peopleOf,
  setOnLeave,
  startClosing,
} from "./license-end";
import { staffExportFiles } from "./staff-export";
import { institutionAiFor } from "./institution-ai";
import { randomBytes } from "node:crypto";

const T0 = new Date("2027-01-13T12:00:00Z");
const day = (n: number) => new Date(T0.getTime() + n * 86_400_000);
let db: Db;
let a: string;
let b: string;
let adv: string;
let admin: string;
let s1: string;
let s2: string;
let sB: string;
const removed: string[] = [];

function staff(name: string, inst: string, role: "advisor" | "administrator", primary = false) {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.edu`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  addStaff(db, { institutionId: inst, accountId: r.accountId, role, primary });
  return r.accountId;
}
function student(name: string, inst: string) {
  const code = createInvite(db, { label: "t", institutionId: inst }).code;
  const r = createAccount(
    db,
    { username: name, email: `${name}@x.edu`, passwordHash: "x" },
    { policy: "invite", inviteCode: code },
  );
  if (!r.ok) throw new Error("setup");
  return r.studentId;
}
const exists = (table: string, id: string) => !!db.$client.prepare(`select 1 from ${table} where id = ?`).get(id);

beforeEach(() => {
  removed.length = 0;
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  a = createInstitution(db, "A College")!.id;
  b = createInstitution(db, "B College")!.id;
  adv = staff("adv", a, "advisor");
  admin = staff("adm", a, "administrator", true);
  staff("advb", b, "advisor");
  s1 = student("s1", a);
  s2 = student("s2", a);
  sB = student("sb", b);
  assignStudent(db, { studentId: s1, advisorAccountId: adv, institutionId: a });
});

describe("a license ends", () => {
  it("runs the whole 30 days: notice, reminders, deletion, business record kept", () => {
    expect(startClosing(db, a, T0)).toMatchObject({ ok: true });
    expect(startClosing(db, a, T0)).toMatchObject({ ok: false });
    expect(db.select().from(institutions).where(eq(institutions.id, a)).get()).toMatchObject({ status: "closing" });
    expect(
      peopleOf(db, a)
        .map((p) => p.role)
        .sort(),
    ).toEqual(["administrator", "advisor", "student", "student"]);

    expect(dueReminders(db, day(3))).toEqual([]);
    expect(dueReminders(db, day(7))).toEqual([{ institutionId: a, day: 7, daysLeft: 23 }]);
    expect(dueReminders(db, day(8))).toEqual([]); // once only
    expect(dueReminders(db, day(22))).toMatchObject([{ day: 21 }]);
    expect(dueReminders(db, day(29))).toMatchObject([{ day: 28, daysLeft: 1 }]);

    expect(deleteDue(db, day(29), (id) => removed.push(id))).toEqual({ students: 0, staff: 0, institutions: 0 }); // too early
    expect(exists("students", s1)).toBe(true);

    expect(deleteDue(db, day(30), (id) => removed.push(id))).toEqual({ students: 2, staff: 2, institutions: 1 });
    expect(removed.sort()).toEqual([s1, s2].sort());
    expect(exists("students", s1)).toBe(false);
    expect(exists("accounts", adv)).toBe(false);
    expect(exists("accounts", admin)).toBe(false);
    // Another institution is untouched, and the business record stays with no personal data.
    expect(exists("students", sB)).toBe(true);
    expect(db.select().from(institutions).where(eq(institutions.id, a)).get()).toMatchObject({
      name: "A College",
      status: "closed",
    });
    // Safe to run twice.
    expect(deleteDue(db, day(31), (id) => removed.push(id))).toEqual({ students: 0, staff: 0, institutions: 0 });
  });

  // Tables that hold an institution id but are not personal data about its people, so they stay after the deletion.
  const KEPT_AFTER_DELETION: Record<string, string> = {
    institution_events: "the owner's audit of support access, about the institution",
    school_dates: "the institution's own calendar of dates, no people",
    institution_requests: "the request that started the pilot, kept as the business record",
  };

  it("leaves no row about the institution in any table, including ones added later", () => {
    addTask(db, { studentId: s1, advisorAccountId: adv, institutionId: a, title: "a task" });
    sendAnnouncement(
      db,
      { accountId: adv, institutionId: a, role: "advisor" },
      { audience: "my_students", body: "hi" },
    );
    recordActivity(db, { institutionId: a, accountId: admin, kind: "approval", text: "Approved someone" });
    startClosing(db, a, T0);
    deleteDue(db, day(30), () => {});
    const left: string[] = [];
    const raw = db.$client;
    const tables = (raw.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]).map(
      (t) => t.name,
    );
    for (const t of tables) {
      if (t in KEPT_AFTER_DELETION) continue;
      const cols = (raw.prepare(`pragma table_info("${t}")`).all() as { name: string }[]).map((c) => c.name);
      if (!cols.includes("institution_id")) continue;
      const n = (raw.prepare(`select count(*) n from "${t}" where institution_id = ?`).get(a) as { n: number }).n;
      if (n > 0) left.push(`${t}=${n}`);
    }
    expect(left).toEqual([]);
  });

  it("can be cancelled while closing, and a closed institution takes no one", () => {
    startClosing(db, a, T0);
    expect(cancelClosing(db, a)).toBe(true);
    expect(deleteDue(db, day(40), () => {})).toEqual({ students: 0, staff: 0, institutions: 0 });
    expect(capacityOf(db, a).used).toBe(2);
  });

  it("export links work for 30 days, for students and staff", () => {
    startClosing(db, a, T0);
    const acc = db.select().from(accounts).where(eq(accounts.studentId, s1)).get()!;
    const token = exportLinkToken(db, acc.id, acc.email, T0);
    expect(peekEmailToken(db, token, "export", day(29))).toMatchObject({ accountId: acc.id });
    expect(peekEmailToken(db, token, "export", day(31))).toBeNull();
    expect(peekEmailToken(db, token, "reset", day(1))).toBeNull(); // not good for anything else
  });

  it("staff exports: an advisor gets theirs, the primary Administrator gets the institution's records", () => {
    sendAnnouncement(
      db,
      { accountId: adv, institutionId: a, role: "advisor" },
      { audience: "my_students", body: "Hi" },
    );
    const names = (id: string) => staffExportFiles(db, id).map((f) => f.name);
    expect(names(adv)).toEqual(["account.json", "announcements-you-sent.json"]);
    expect(names(admin)).toEqual(
      expect.arrayContaining(["roster.json", "advisor-notes.json", "assignment-history.json"]),
    );
    expect(db.select().from(announcements).all()).toHaveLength(1);
  });
});

describe("a student who leaves, or goes on leave", () => {
  it("Left frees the seat and the advisor at once, and the account goes after 30 days", () => {
    expect(markLeft(db, a, s1, T0)).toMatchObject({ ok: true });
    expect(advises(db, adv, s1)).toBe(false);
    expect(capacityOf(db, a).used).toBe(1);
    expect(deleteDue(db, day(29), () => {}).students).toBe(0);
    expect(deleteDue(db, day(30), (id) => removed.push(id)).students).toBe(1);
    expect(exists("students", s1)).toBe(false);
    expect(exists("students", s2)).toBe(true);
    expect(markLeft(db, a, sB, T0)).toMatchObject({ ok: false }); // another institution's student
  });

  it("On leave frees the seat, ends the assignment, pauses AI, keeps the data; return needs a seat", () => {
    expect(setOnLeave(db, a, s1, true)).toEqual({ ok: true });
    expect(advises(db, adv, s1)).toBe(false);
    expect(capacityOf(db, a).used).toBe(1);
    expect(institutionAiFor(db, s1, randomBytes(32))).toMatchObject({ state: "paused" });
    setSeatLimit(db, a, 1);
    expect(setOnLeave(db, a, s1, false)).toMatchObject({ ok: false });
    setSeatLimit(db, a, 5);
    expect(setOnLeave(db, a, s1, false)).toEqual({ ok: true });
    expect(db.select().from(students).where(eq(students.id, s1)).get()?.onLeave).toBe(false);
  });
});

describe("a personal email", () => {
  it("only a confirmed one can sign in, once, within 15 minutes", () => {
    const acc = db.select().from(accounts).where(eq(accounts.studentId, s1)).get()!;
    const set = setPersonalEmail(db, acc.id, "Pat@Gmail.com", T0);
    if (!set.ok) throw new Error("setup");
    expect(personalSigninToken(db, "pat@gmail.com", T0)).toBeNull(); // not confirmed yet
    expect(confirmPersonalEmail(db, set.token, T0)).toBe(true);
    expect(confirmPersonalEmail(db, set.token, T0)).toBe(false);
    const link = personalSigninToken(db, "PAT@gmail.com", T0)!;
    expect(consumePersonalSignin(db, link.token, new Date(T0.getTime() + 16 * 60_000))).toBeNull();
    const again = personalSigninToken(db, "pat@gmail.com", T0)!;
    expect(consumePersonalSignin(db, again.token, new Date(T0.getTime() + 60_000))).toBe(acc.id);
    expect(consumePersonalSignin(db, again.token, new Date(T0.getTime() + 61_000))).toBeNull();
  });

  it("an unknown address gets nothing; an address in use by another account is refused", () => {
    expect(personalSigninToken(db, "nobody@gmail.com", T0)).toBeNull();
    const one = db.select().from(accounts).where(eq(accounts.studentId, s1)).get()!;
    const two = db.select().from(accounts).where(eq(accounts.studentId, s2)).get()!;
    expect(setPersonalEmail(db, one.id, "shared@gmail.com").ok).toBe(true);
    expect(setPersonalEmail(db, two.id, "shared@gmail.com")).toMatchObject({ ok: false });
    expect(setPersonalEmail(db, two.id, two.email)).toMatchObject({ ok: false });
  });

  it("an export link can go to the personal address too", () => {
    const acc = db.select().from(accounts).where(eq(accounts.studentId, s1)).get()!;
    const set = setPersonalEmail(db, acc.id, "pat@gmail.com", T0);
    if (!set.ok) throw new Error("setup");
    confirmPersonalEmail(db, set.token, T0);
    const t = exportLinkToken(db, acc.id, "pat@gmail.com", T0);
    expect(peekEmailToken(db, t, "export", T0)).toMatchObject({ accountId: acc.id });
  });
});
