import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { advisorAssignmentHistory, advisorAssignments, students } from "@/shared/db/schema";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution } from "./institutions";
import { addStaff } from "./staff";
import { addNote, advises, assignStudent, assignedStudentIds, notesFor } from "./assignments";
import { advisorStudents } from "./advisor";

let db: Db;
let a: string; // institution A
let b: string;
let adv1: string;
let adv2: string;
let advB: string;
let s1: string;
let s2: string;
let sB: string;

function staff(name: string, inst: string) {
  const r = createStaffAccount(db, { username: name, email: `${name}@x.edu`, passwordHash: "h", verified: true });
  if (!r.ok) throw new Error("setup");
  addStaff(db, { institutionId: inst, accountId: r.accountId, role: "advisor" });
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

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "first", email: "first@x.edu", passwordHash: "x" });
  a = createInstitution(db, "A College")!.id;
  b = createInstitution(db, "B College")!.id;
  adv1 = staff("adv1", a);
  adv2 = staff("adv2", a);
  advB = staff("advb", b);
  s1 = student("s1", a);
  s2 = student("s2", a);
  sB = student("sb", b);
});

describe("assignments", () => {
  it("an advisor sees only the students assigned to them", () => {
    expect(assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: a })).toEqual({ ok: true });
    assignStudent(db, { studentId: s2, advisorAccountId: adv2, institutionId: a });
    expect(assignedStudentIds(db, adv1)).toEqual([s1]);
    expect(advisorStudents(db, a, assignedStudentIds(db, adv1)).map((r) => r.studentId)).toEqual([s1]);
    expect(advises(db, adv1, s2)).toBe(false);
    expect(advises(db, adv2, s2)).toBe(true);
  });

  it("refuses another institution's advisor or student, in code and in the database", () => {
    expect(assignStudent(db, { studentId: s1, advisorAccountId: advB, institutionId: a })).toMatchObject({ ok: false });
    expect(assignStudent(db, { studentId: sB, advisorAccountId: adv1, institutionId: a })).toMatchObject({ ok: false });
    expect(() =>
      db.insert(advisorAssignments).values({ studentId: s1, advisorAccountId: advB, institutionId: a }).run(),
    ).toThrow(/same institution/);
    expect(() =>
      db.insert(advisorAssignments).values({ studentId: sB, advisorAccountId: advB, institutionId: a }).run(),
    ).toThrow();
  });

  it("a student moves to the new advisor with their notes, and the old assignment goes to history", () => {
    assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: a });
    addNote(db, { studentId: s1, authorAccountId: adv1, institutionId: a, body: "Met on Monday" });
    assignStudent(db, { studentId: s1, advisorAccountId: adv2, institutionId: a });
    expect(advises(db, adv1, s1)).toBe(false);
    expect(advises(db, adv2, s1)).toBe(true);
    expect(notesFor(db, s1).map((n) => [n.body, n.author])).toEqual([["Met on Monday", "adv1"]]);
    const hist = db.select().from(advisorAssignmentHistory).all();
    expect(hist).toHaveLength(1);
    expect(hist[0]).toMatchObject({ advisorAccountId: adv1, endedReason: "reassigned" });
  });

  it("a removed advisor cannot be assigned", () => {
    addStaff(db, { institutionId: a, accountId: adv2, role: "advisor", status: "removed" });
    expect(assignStudent(db, { studentId: s1, advisorAccountId: adv2, institutionId: a })).toMatchObject({ ok: false });
  });

  it("a student who leaves the institution loses the assignment, kept in history", () => {
    assignStudent(db, { studentId: s1, advisorAccountId: adv1, institutionId: a });
    db.update(students).set({ institutionId: null }).where(eq(students.id, s1)).run();
    expect(advises(db, adv1, s1)).toBe(false);
    expect(db.select().from(advisorAssignmentHistory).all()[0]).toMatchObject({ studentId: s1, endedReason: "left" });
  });

  it("an empty note is refused", () => {
    expect(addNote(db, { studentId: s1, authorAccountId: adv1, institutionId: a, body: "  " })).toMatchObject({
      ok: false,
    });
  });
});
