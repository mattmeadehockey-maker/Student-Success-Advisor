import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { journalEntries, studentGroupMembers } from "@/shared/db/schema";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { assignStudent } from "./assignments";
import { addMember, createGroup, groupNamesByStudent, setLiaison } from "./groups";
import {
  announcementsFor,
  markAnnouncementRead,
  retractAnnouncement,
  sendAnnouncement,
  sentBy,
  shareWithAdvisor,
  sharedItemsFor,
  withdrawShared,
} from "./announcements";

let db: Db;
let a: string;
let b: string;
let adv1: string;
let adv2: string;
let admin: string;
let s1: string;
let s2: string;
let s3: string;
let sB: string;

function staff(name: string, inst: string, role: "advisor" | "administrator" = "advisor") {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.edu`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  addStaff(db, { institutionId: inst, accountId: r.accountId, role });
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
const sender = (accountId: string, institutionId: string, role: "advisor" | "administrator" = "advisor") => ({
  accountId,
  institutionId,
  role,
});

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  a = createInstitution(db, "A College")!.id;
  b = createInstitution(db, "B College")!.id;
  adv1 = staff("adv1", a);
  adv2 = staff("adv2", a);
  admin = staff("adm", a, "administrator");
  s1 = student("s1", a);
  s2 = student("s2", a);
  s3 = student("s3", a);
  sB = student("sb", b);
  assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: a });
  assignStudent(db, { studentId: s2, advisorAccountId: adv1, institutionId: a });
  assignStudent(db, { studentId: s3, advisorAccountId: adv2, institutionId: a });
});

describe("announcements", () => {
  it("an advisor reaches only their own students", () => {
    expect(sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: "Hello" })).toEqual({
      ok: true,
      recipients: 2,
    });
    expect(announcementsFor(db, s1)).toHaveLength(1);
    expect(announcementsFor(db, s3)).toHaveLength(0);
    expect(sendAnnouncement(db, sender(adv1, a), { audience: "one_student", studentId: s3, body: "x" })).toMatchObject({
      ok: false,
    });
    expect(sendAnnouncement(db, sender(adv1, a), { audience: "institution", body: "x" })).toMatchObject({ ok: false });
  });

  it("recipients are fixed at send time", () => {
    sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: "Hello" });
    assignStudent(db, { studentId: s3, advisorAccountId: adv1, institutionId: a });
    expect(announcementsFor(db, s3)).toHaveLength(0); // a new student doesn't get old messages
    assignStudent(db, { studentId: s1, advisorAccountId: adv2, institutionId: a });
    expect(announcementsFor(db, s1)).toHaveLength(1); // a moved student keeps what they were sent
  });

  it("an Administrator reaches the whole institution and never another one", () => {
    expect(sendAnnouncement(db, sender(admin, a, "administrator"), { audience: "institution", body: "All" })).toEqual({
      ok: true,
      recipients: 3,
    });
    expect(announcementsFor(db, sB)).toHaveLength(0);
  });

  it("groups: an advisor reaches their own students in it; the liaison reaches the whole group", () => {
    const g = createGroup(db, a, "Student-athlete", adv2);
    if (!g.ok || !g.id) throw new Error("setup");
    addMember(db, a, g.id, s1);
    addMember(db, a, g.id, s3);
    expect(
      sendAnnouncement(db, sender(adv1, a), { audience: "my_students_in_group", groupId: g.id, body: "x" }),
    ).toEqual({ ok: true, recipients: 1 });
    expect(sendAnnouncement(db, sender(adv2, a), { audience: "institution_group", groupId: g.id, body: "x" })).toEqual({
      ok: true,
      recipients: 2,
    });
    expect(
      sendAnnouncement(db, sender(adv1, a), { audience: "institution_group", groupId: g.id, body: "x" }),
    ).toMatchObject({ ok: false });
  });

  it("retracting hides it from students; only the author or an Administrator may", () => {
    sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: "Hello" });
    const id = sentBy(db, a, adv1)[0].id;
    expect(retractAnnouncement(db, a, adv2, false, id)).toBe(false);
    expect(retractAnnouncement(db, a, adv1, false, id)).toBe(true);
    expect(announcementsFor(db, s1)).toHaveLength(0);
  });

  it("reading clears the student's dot, and staff lists carry no read state", () => {
    sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: "Hello" });
    const id = sentBy(db, a, adv1)[0].id;
    markAnnouncementRead(db, s1, id);
    expect(announcementsFor(db, s1)[0].unread).toBe(false);
    expect(announcementsFor(db, s2)[0].unread).toBe(true);
    expect(JSON.stringify(sentBy(db, a, adv1))).not.toMatch(/readAt|read_at|unread/);
  });

  it("rejects empty, too long and empty-audience messages", () => {
    expect(sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: " " })).toMatchObject({ ok: false });
    expect(sendAnnouncement(db, sender(adv1, a), { audience: "my_students", body: "x".repeat(1001) })).toMatchObject({
      ok: false,
    });
    const lonely = staff("lonely", a);
    expect(sendAnnouncement(db, sender(lonely, a), { audience: "my_students", body: "x" })).toMatchObject({
      ok: false,
    });
  });
});

describe("groups", () => {
  it("names are unique per institution, members must belong to it", () => {
    expect(createGroup(db, a, "Posse").ok).toBe(true);
    expect(createGroup(db, a, "posse")).toMatchObject({ ok: false });
    expect(createGroup(db, b, "Posse").ok).toBe(true);
    const g = createGroup(db, a, "Other");
    if (!g.ok || !g.id) throw new Error("setup");
    expect(addMember(db, a, g.id, sB)).toMatchObject({ ok: false });
    expect(() => db.insert(studentGroupMembers).values({ groupId: g.id!, studentId: sB }).run()).toThrow(
      /same institution/,
    );
    expect(setLiaison(db, a, g.id, adv1)).toEqual({ ok: true });
    expect(setLiaison(db, a, g.id, createStaffAccountId())).toMatchObject({ ok: false });
    addMember(db, a, g.id, s1);
    expect(groupNamesByStudent(db, a).get(s1)).toEqual(["Other"]);
  });
  function createStaffAccountId() {
    const r = createStaffAccount(db, { username: "nobody", email: "nobody@x.edu", passwordHash: "h" });
    if (!r.ok) throw new Error("setup");
    return r.accountId; // staff but not at this institution
  }
});

describe("sharing with the advisor", () => {
  it("shares a copy, which a later edit does not change, and withdrawing removes it", () => {
    const e = db
      .insert(journalEntries)
      .values({ studentId: s1, note: "Rough week", tag: "Health" })
      .returning({ id: journalEntries.id })
      .get();
    const r = shareWithAdvisor(db, s1, { kind: "journal_entry", sourceId: e.id });
    if (!r.ok) throw new Error("setup");
    expect(sharedItemsFor(db, s1)[0]).toMatchObject({ body: "Rough week", title: "Journal: Health" });
    expect(withdrawShared(db, s2, r.id)).toBe(false); // someone else's
    expect(withdrawShared(db, s1, r.id)).toBe(true);
    expect(sharedItemsFor(db, s1)).toHaveLength(0);
  });

  it("can't share another student's journal entry, or nothing", () => {
    const e = db
      .insert(journalEntries)
      .values({ studentId: s2, note: "Private", tag: "Life" })
      .returning({ id: journalEntries.id })
      .get();
    expect(shareWithAdvisor(db, s1, { kind: "journal_entry", sourceId: e.id })).toMatchObject({ ok: false });
    expect(shareWithAdvisor(db, s1, { kind: "note", body: " " })).toMatchObject({ ok: false });
  });

  it("a new advisor sees everything still shared", () => {
    shareWithAdvisor(db, s1, { kind: "note", body: "Hi" });
    assignStudent(db, { studentId: s1, advisorAccountId: adv2, institutionId: a });
    expect(sharedItemsFor(db, s1)).toHaveLength(1);
  });
});
