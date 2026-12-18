import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { students } from "@/shared/db/schema";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { finishDegreeReport, startDegreeReport } from "@/features/data/degree/store";
import { EMPTY_PROGRESS } from "@/features/data/degree/test-fixtures";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { advises, assignStudent } from "./assignments";
import { capacityOf, setSeatLimit } from "./capacity";
import { deleteDue, setOnLeave } from "./license-end";
import {
  awaitingConfirmation,
  closeGraduated,
  confirmGraduating,
  dueGraduationNotices,
  graduationBannerDate,
  parseGraduationDate,
  setReportedGraduationDate,
  setGraduationDate,
} from "./graduation";

const T0 = new Date("2027-04-01T12:00:00Z");
const day = (n: number) => new Date(T0.getTime() + n * 86_400_000);
let db: Db;
let a: string;
let b: string;
let adv: string;
let s1: string;
let s2: string;
let sB: string;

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
const row = (id: string) => db.select().from(students).where(eq(students.id, id)).get()!;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  a = createInstitution(db, "A College")!.id;
  b = createInstitution(db, "B College")!.id;
  const r = createStaffAccount(db, { username: "adv", email: "adv@x.edu", passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  adv = r.accountId;
  addStaff(db, { institutionId: a, accountId: adv, role: "advisor" });
  s1 = student("s1", a);
  s2 = student("s2", a);
  sB = student("sb", b);
  assignStudent(db, { studentId: s1, advisorAccountId: adv, institutionId: a });
});

describe("setting a graduation date", () => {
  it("only for a student of that institution, and a Workday date is not replaced by a lower source", () => {
    expect(setGraduationDate(db, a, sB, day(40), "profile")).toMatchObject({ ok: false });
    expect(setGraduationDate(db, a, s1, new Date("nope"), "profile")).toMatchObject({ ok: false });
    expect(setGraduationDate(db, a, s1, day(40), "profile")).toEqual({ ok: true, changed: true });
    expect(setGraduationDate(db, a, s1, day(40), "profile")).toEqual({ ok: true, changed: false });
    expect(setGraduationDate(db, a, s1, day(41), "student_report")).toMatchObject({ ok: true });
    expect(setGraduationDate(db, a, s1, day(42), "workday")).toMatchObject({ ok: true });
    expect(setGraduationDate(db, a, s1, day(50), "student_report")).toMatchObject({ ok: false });
    expect(row(s1)).toMatchObject({ graduationDateSource: "workday" });
    // An Administrator's own date replaces a student's, but never an official one.
    expect(setGraduationDate(db, a, s2, day(40), "student_report")).toMatchObject({ ok: true });
    expect(setGraduationDate(db, a, s2, day(41), "administrator")).toMatchObject({ ok: true });
    expect(setGraduationDate(db, a, s2, day(42), "profile")).toMatchObject({ ok: false });
    expect(setGraduationDate(db, a, s2, null, "administrator")).toEqual({ ok: true, changed: true });
    expect(row(s2)).toMatchObject({ graduationDate: null, graduationDateSource: null });
    expect(row(s1).graduationDate?.getTime()).toBe(day(42).getTime());
  });
});

describe("reminders", () => {
  it("sends one reminder inside the 30 days, none earlier, and none twice", () => {
    setGraduationDate(db, a, s1, day(45), "workday");
    expect(dueGraduationNotices(db, day(0))).toEqual([]); // 45 days out
    expect(dueGraduationNotices(db, day(14))).toEqual([]); // 31 days out
    const due = dueGraduationNotices(db, day(15)); // 30 days out
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ studentId: s1, institutionId: a, kind: "reminder", daysLeft: 30 });
    expect(dueGraduationNotices(db, day(16))).toEqual([]);
    expect(dueGraduationNotices(db, day(44))).toEqual([]);
  });

  it("sends a 'changed' note when the date moves, and starts over if it moves out of the window", () => {
    setGraduationDate(db, a, s1, day(45), "workday");
    expect(dueGraduationNotices(db, day(20))).toHaveLength(1); // reminder
    setGraduationDate(db, a, s1, day(60), "workday"); // an extra term: now 40 days out
    const moved = dueGraduationNotices(db, day(20));
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ kind: "changed", daysLeft: 40 });
    expect(dueGraduationNotices(db, day(21))).toEqual([]);
    const again = dueGraduationNotices(db, day(30)); // 30 days out: the reminder fires for the new date
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ kind: "reminder" });
  });

  it("does not remind someone who left, is on leave, or whose date has passed", () => {
    setGraduationDate(db, a, s1, day(10), "workday");
    setGraduationDate(db, a, s2, day(10), "workday");
    setOnLeave(db, a, s2, true);
    expect(dueGraduationNotices(db, day(11))).toEqual([]); // passed: closing handles it
    expect(dueGraduationNotices(db, day(0)).map((n) => n.studentId)).toEqual([s1]);
  });
});

describe("closing on graduation day", () => {
  it("an official date closes the account: seat freed, advisor cut off, 30 days, then deleted", () => {
    setGraduationDate(db, a, s1, day(10), "workday");
    setSeatLimit(db, a, 5);
    const before = capacityOf(db, a).used;
    expect(closeGraduated(db, day(9))).toEqual([]);
    const closed = closeGraduated(db, day(10));
    expect(closed.map((g) => g.studentId)).toEqual([s1]);
    expect(capacityOf(db, a).used).toBe(before - 1);
    expect(advises(db, adv, s1)).toBe(false);
    expect(row(s1).institutionId).toBeNull();
    expect(row(s1).deleteAfter?.getTime()).toBe(day(40).getTime());
    expect(closeGraduated(db, day(11))).toEqual([]); // safe to run twice
    const gone: string[] = [];
    expect(deleteDue(db, day(39), (id) => gone.push(id)).students).toBe(0);
    expect(deleteDue(db, day(40), (id) => gone.push(id)).students).toBe(1);
    expect(gone).toEqual([s1]);
  });

  it("a date from the student's own report or profile never closes anything by itself", () => {
    setGraduationDate(db, a, s1, day(10), "student_report");
    setGraduationDate(db, a, s2, day(10), "profile");
    expect(closeGraduated(db, day(100))).toEqual([]);
    expect(row(s1).institutionId).toBe(a);
    expect(row(s2).institutionId).toBe(a);
    expect(
      awaitingConfirmation(db, a, day(100))
        .map((g) => g.studentId)
        .sort(),
    ).toEqual([s1, s2].sort());
    expect(awaitingConfirmation(db, a, day(5))).toEqual([]); // not yet graduated
    expect(awaitingConfirmation(db, b, day(100))).toEqual([]); // another institution sees none
  });

  it("the Administrator's confirmation closes only people of that institution who are past their date", () => {
    setGraduationDate(db, a, s1, day(10), "student_report");
    setGraduationDate(db, a, s2, day(50), "profile"); // not yet
    setGraduationDate(db, b, sB, day(10), "profile");
    const closed = confirmGraduating(db, a, [s1, s2, sB, "no-such-student"], day(11));
    expect(closed.map((g) => g.studentId)).toEqual([s1]);
    expect(row(s1).institutionId).toBeNull();
    expect(row(s1).deleteAfter?.getTime()).toBe(day(41).getTime());
    expect(row(s2).institutionId).toBe(a);
    expect(row(sB).institutionId).toBe(b);
    expect(confirmGraduating(db, a, [s1], day(12))).toEqual([]); // already closed
  });

  it("a student on leave is not closed", () => {
    setGraduationDate(db, a, s2, day(10), "workday");
    setOnLeave(db, a, s2, true);
    expect(closeGraduated(db, day(20))).toEqual([]);
    expect(row(s2).institutionId).toBe(a);
  });
});

describe("the in-app banner", () => {
  it("shows only in the 30 days before the date, for a student still at an institution", () => {
    const d = day(45);
    expect(graduationBannerDate(d, true, day(0))).toBeNull();
    expect(graduationBannerDate(d, true, day(15))?.getTime()).toBe(d.getTime());
    expect(graduationBannerDate(d, true, day(44))?.getTime()).toBe(d.getTime());
    expect(graduationBannerDate(d, true, day(45))).toBeNull(); // the day itself: closing takes over
    expect(graduationBannerDate(d, false, day(20))).toBeNull(); // an individual, or already left
    expect(graduationBannerDate(null, true, day(20))).toBeNull();
  });
});

describe("a graduation date read from a degree report", () => {
  const iso = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
  it("reads the ways a report prints a date, and never guesses", () => {
    expect(iso(parseGraduationDate("2027-05-16"))).toBe("2027-05-16");
    expect(iso(parseGraduationDate("May 16, 2027"))).toBe("2027-05-16");
    expect(iso(parseGraduationDate("5/16/2027"))).toBe("2027-05-16");
    expect(iso(parseGraduationDate("May 2027"))).toBe("2027-05-31");
    expect(iso(parseGraduationDate("Feb 2028"))).toBe("2028-02-29");
    expect(iso(parseGraduationDate("Spring 2027"))).toBe("2027-05-31");
    expect(iso(parseGraduationDate("Fall 2026"))).toBe("2026-12-31");
    expect(parseGraduationDate("soon")).toBeNull();
    expect(parseGraduationDate("2027")).toBeNull();
    expect(parseGraduationDate("Feb 30, 2027")).toBeNull();
    expect(parseGraduationDate("May 2227")).toBeNull();
    expect(parseGraduationDate("")).toBeNull();
    expect(parseGraduationDate(null)).toBeNull();
  });

  it("is kept as a reminder-only date, and never replaces one from the Administrator or Workday", () => {
    expect(setReportedGraduationDate(db, s1, "Spring 2027")).toBe(true);
    expect(row(s1)).toMatchObject({ graduationDateSource: "student_report" });
    expect(setReportedGraduationDate(db, s1, "Spring 2027")).toBe(false); // nothing changed
    expect(setReportedGraduationDate(db, s1, "not a date")).toBe(false);
    setGraduationDate(db, a, s1, day(90), "administrator");
    expect(setReportedGraduationDate(db, s1, "Spring 2030")).toBe(false);
    expect(row(s1).graduationDate?.getTime()).toBe(day(90).getTime());
    expect(closeGraduated(db, day(500))).toEqual([]); // a report's date never closes anyone
  });

  it("does nothing for a student who is not at an institution", () => {
    const code = createInvite(db, { label: "t" }).code;
    const r = createAccount(
      db,
      { username: "solo", email: "solo@x.edu", passwordHash: "x" },
      { policy: "invite", inviteCode: code },
    );
    if (!r.ok) throw new Error("setup");
    expect(setReportedGraduationDate(db, r.studentId, "May 2027")).toBe(false);
  });

  it("is filled in when a degree report is read", () => {
    const rep = startDegreeReport(db, s1, "report.pdf");
    finishDegreeReport(db, s1, rep.id, { ...EMPTY_PROGRESS, expectedGraduation: "May 2027" }, "m");
    expect(iso(row(s1).graduationDate)).toBe("2027-05-31");
    expect(row(s1)).toMatchObject({ graduationDateSource: "student_report" });
  });
});
