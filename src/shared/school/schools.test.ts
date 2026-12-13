import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import {
  createSchool,
  endSchoolLicense,
  listSchools,
  schoolOfStudent,
  studentIsInSchool,
  studentsInSchool,
} from "./schools";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;

function account(name: string, inviteCode?: string) {
  const r = createAccount(
    db,
    { username: name, email: `${name}@example.com`, passwordHash: "x" },
    inviteCode ? { policy: "invite", inviteCode, now: NOW } : undefined,
  );
  if (!r.ok) throw new Error(r.message);
  return r.studentId;
}
const invite = (schoolId?: string) => createInvite(db, { label: "t", schoolId, now: NOW }).code;

let babson: string;
let other: string;
beforeEach(() => {
  db = openDb(":memory:");
  account("boss"); // the first account is the admin
  babson = listSchools(db).find((s) => s.name === "Babson College")!.id;
  other = createSchool(db, "Other College")!.id;
});

describe("schools", () => {
  it("starts with Babson as a pilot school with the advisor view off", () => {
    const s = listSchools(db).find((x) => x.id === babson)!;
    expect(s.status).toBe("pilot");
    expect(s.advisorViewEnabled).toBe(false);
  });

  it("puts a student under the school whose invite they used, and nobody else", () => {
    const a = account("ann", invite(babson));
    const b = account("bea", invite(other));
    const c = account("cam", invite()); // an ordinary invite
    expect(schoolOfStudent(db, a)?.id).toBe(babson);
    expect(schoolOfStudent(db, b)?.id).toBe(other);
    expect(schoolOfStudent(db, c)).toBeNull();
  });

  it("lists only that school's students", () => {
    const a = account("ann", invite(babson));
    const b = account("bea", invite(other));
    account("cam");
    expect(studentsInSchool(db, babson).map((s) => s.id)).toEqual([a]);
    expect(studentsInSchool(db, other).map((s) => s.id)).toEqual([b]);
    expect(studentIsInSchool(db, a, other)).toBe(false);
  });

  it("an ended license covers no one, and the students keep their account", () => {
    const a = account("ann", invite(babson));
    endSchoolLicense(db, babson);
    expect(studentsInSchool(db, babson)).toEqual([]);
    expect(schoolOfStudent(db, a)).toBeNull();
  });

  it("an unknown or reused invite never joins a school", () => {
    const code = invite(babson);
    account("ann", code);
    // The code is spent; a second sign-up with it is an individual (or refused), never a Babson student.
    const r = createAccount(
      db,
      { username: "dan", email: "dan@example.com", passwordHash: "x" },
      { policy: "open", inviteCode: code, now: NOW },
    );
    if (r.ok) expect(schoolOfStudent(db, r.studentId)).toBeNull();
  });
});

describe("school name for matching documents", () => {
  it("uses the covering school's own name, whatever the student typed on their profile", async () => {
    const { studentSchool } = await import("@/shared/knowledge/store");
    const { accountProfiles } = await import("@/shared/db/schema");
    const covered = account("cov", invite(babson));
    const alone = account("alone");
    db.insert(accountProfiles)
      .values({ studentId: covered, school: "Some Other College" })
      .onConflictDoUpdate({ target: accountProfiles.studentId, set: { school: "Some Other College" } })
      .run();
    db.insert(accountProfiles).values({ studentId: alone, school: "Babson" }).run();
    expect(studentSchool(db, covered)).toBe("Babson College");
    expect(studentSchool(db, alone)).toBe("Babson");
    endSchoolLicense(db, babson);
    expect(studentSchool(db, covered)).toBe("Some Other College");
  });
});
