import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount, createStaffAccount } from "@/shared/auth/accounts";
import { addStaff, removeStaff } from "./staff";
import { createInvite } from "@/shared/auth/invites";
import { assignments, chatConversations, chatMessages, courses, studentSegments } from "@/shared/db/schema";
import { advisorInstitutionFor, advisorStudents, officeView, setAdvisorView } from "./advisor";
import { createInstitution, endInstitutionLicense, listInstitutions } from "./institutions";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;
let babson: string;
let other: string;

function account(name: string, institutionId?: string) {
  const code = institutionId ? createInvite(db, { label: "t", institutionId, now: NOW }).code : undefined;
  const r = createAccount(
    db,
    { username: name, email: `${name}@example.com`, passwordHash: "x", firstName: name, lastName: "Test" },
    code ? { policy: "invite", inviteCode: code, now: NOW } : undefined,
  );
  if (!r.ok) throw new Error(r.message);
  return r;
}

/** A staff account made an advisor of the institution (staff have no student record). */
function advisor(name: string, institutionId: string) {
  const made = createStaffAccount(db, {
    username: name,
    email: `${name}@example.com`,
    passwordHash: "x",
    verified: true,
  });
  if (!made.ok) throw new Error(made.message);
  const added = addStaff(db, { institutionId, accountId: made.accountId, role: "advisor" });
  if (!added.ok) throw new Error(added.message);
  return made;
}

function course(studentId: string, code: string) {
  return db
    .insert(courses)
    .values({ studentId, name: code, code, term: "Fall 2026", termStartDate: "2026-09-01" })
    .returning({ id: courses.id })
    .get().id;
}

function segment(studentId: string, extra: Partial<typeof studentSegments.$inferInsert> = {}) {
  db.insert(studentSegments)
    .values({ studentId, stage: "active", signals: [], engagement: 50, computedAt: NOW, ...extra })
    .run();
}

beforeEach(() => {
  db = openDb(":memory:");
  account("boss");
  babson = listInstitutions(db).find((s) => s.name === "Babson College")!.id;
  other = createInstitution(db, "Other College")!.id;
});

describe("advisor access", () => {
  it("needs an advisor row AND the institution's view switched on", () => {
    const stranger = account("adv"); // a student account is not staff
    expect(advisorInstitutionFor(db, stranger.accountId)).toBeNull();
    const adv = advisor("advisor1", babson);
    expect(advisorInstitutionFor(db, adv.accountId)).toBeNull(); // view still off
    setAdvisorView(db, babson, true);
    expect(advisorInstitutionFor(db, adv.accountId)?.id).toBe(babson);
    removeStaff(db, adv.accountId);
    expect(advisorInstitutionFor(db, adv.accountId)).toBeNull();
  });

  it("ends when the license ends", () => {
    const adv = advisor("advisor1", babson);
    setAdvisorView(db, babson, true);
    endInstitutionLicense(db, babson);
    expect(advisorInstitutionFor(db, adv.accountId)).toBeNull();
  });
});

describe("advisor summaries", () => {
  it("shows only the institution's own students, with alerts first", () => {
    const a = account("ann", babson);
    const b = account("bea", babson);
    const x = account("xia", other);
    account("ivy"); // an individual
    const ca = course(a.studentId, "FIN 201");
    course(b.studentId, "ACC 100");
    course(x.studentId, "MKT 101");
    segment(a.studentId, {
      signals: ["below_target"],
      letters: { [ca]: { letter: "C", percent: 72 } },
      prevLetters: { [ca]: { letter: "B", percent: 82 } },
    });
    segment(b.studentId);
    for (let i = 0; i < 3; i++)
      db.insert(assignments)
        .values({ courseId: ca, title: `HW ${i}`, pointsPossible: 10, status: "missing" })
        .run();

    const rows = advisorStudents(db, babson);
    expect(rows.map((r) => r.name)).toEqual(["ann Test", "bea Test"]);
    expect(rows[0].alerts).toEqual([
      "A course is below the student's own goal",
      "3 missing assignments",
      "FIN 201 fell 10 points",
    ]);
    expect(rows[0].courses).toEqual([{ name: "FIN 201", letter: "C", percent: 72 }]);
    expect(rows[1].alerts).toEqual([]);
    expect(JSON.stringify(advisorStudents(db, other))).not.toContain("ann");
  });

  it("never carries chat text", () => {
    const a = account("ann", babson);
    const convo = db
      .insert(chatConversations)
      .values({ studentId: a.studentId, title: "SECRET-TITLE" })
      .returning({ id: chatConversations.id })
      .get().id;
    db.insert(chatMessages)
      .values({ studentId: a.studentId, conversationId: convo, role: "user", content: "SECRET-CHAT" })
      .run();
    segment(a.studentId);
    const dump = JSON.stringify(advisorStudents(db, babson));
    expect(dump).not.toContain("SECRET");
  });

  it("an office view hides groups smaller than three", () => {
    const rows = ["a", "b", "c", "d"].map((n, i) => ({
      studentId: n,
      name: n,
      courses: [],
      missing: 0,
      alerts:
        i < 3 ? ["A course is below the student's own goal", "FIN 201 fell 8 points"] : ["Has stopped using the app"],
      activity: null,
    }));
    const v = officeView(rows);
    expect(v.students).toBe(4);
    expect(v.withAlerts).toBe(4);
    expect(v.commonAlerts.map((c) => c.alert)).toContain("A course is below the student's own goal");
    expect(v.commonAlerts.map((c) => c.alert)).not.toContain("Has stopped using the app"); // only one student
    expect(v.hardCourses).toEqual([{ course: "FIN 201", students: 3 }]);
  });
});
