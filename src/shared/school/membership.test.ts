import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { accounts, students } from "@/shared/db/schema";
import { listUsers } from "@/shared/auth/admin-store";
import { createSchool, endSchoolLicense, studentsInSchool } from "./schools";
import { setSeatLimit } from "./capacity";
import { moveStudentToSchool, removeStudentFromSchool } from "./membership";

let db: Db;
let school: string;

function person(name: string): string {
  createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
  return db.select({ id: accounts.studentId }).from(accounts).where(eq(accounts.username, name)).get()!.id;
}

beforeEach(() => {
  db = openDb(":memory:");
  person("boss");
  school = createSchool(db, "Move College")!.id;
});

describe("moveStudentToSchool", () => {
  it("puts an individual into a school and counts a seat", () => {
    const a = person("alice");
    expect(moveStudentToSchool(db, a, school)).toEqual({ ok: true, schoolName: "Move College" });
    expect(studentsInSchool(db, school).map((s) => s.id)).toEqual([a]);
  });

  it("refuses when the seats are full", () => {
    setSeatLimit(db, school, 1);
    expect(moveStudentToSchool(db, person("a"), school).ok).toBe(true);
    expect(moveStudentToSchool(db, person("b"), school)).toMatchObject({ ok: false });
    expect(studentsInSchool(db, school)).toHaveLength(1);
  });

  it("refuses an ended school, an unknown school, and a student already in one", () => {
    const a = person("a");
    const other = createSchool(db, "Other College")!.id;
    expect(moveStudentToSchool(db, a, "nope").ok).toBe(false);
    expect(moveStudentToSchool(db, a, school).ok).toBe(true);
    expect(moveStudentToSchool(db, a, other)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Remove them/),
    });
    endSchoolLicense(db, other);
    expect(moveStudentToSchool(db, person("c"), other)).toMatchObject({ ok: false });
  });
});

describe("removeStudentFromSchool", () => {
  it("returns them to individual and names the school they left", () => {
    const a = person("a");
    moveStudentToSchool(db, a, school);
    expect(removeStudentFromSchool(db, a)).toBe("Move College");
    expect(db.select({ s: students.schoolId }).from(students).where(eq(students.id, a)).get()?.s).toBeNull();
    expect(removeStudentFromSchool(db, a)).toBeNull();
  });
});

describe("People filter by organization", () => {
  it("lists individuals or one school's students", () => {
    const a = person("a");
    person("b");
    moveStudentToSchool(db, a, school);
    const names = (scope: string) =>
      listUsers(db, { scope })
        .map((u) => u.username)
        .sort();
    expect(names("individual")).toEqual(["b", "boss"]);
    expect(names(school)).toEqual(["a"]);
    expect(listUsers(db, { scope: school })[0]).toMatchObject({ schoolName: "Move College" });
  });
});
