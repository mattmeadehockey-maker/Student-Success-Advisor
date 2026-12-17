import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { accounts, students } from "@/shared/db/schema";
import { listUsers } from "@/shared/auth/admin-store";
import { createInstitution, endInstitutionLicense, studentsInInstitution } from "./institutions";
import { setSeatLimit } from "./capacity";
import { moveStudentToInstitution, removeStudentFromInstitution } from "./membership";

let db: Db;
let school: string;

function person(name: string): string {
  createAccount(db, { username: name, email: `${name}@example.com`, passwordHash: "x" });
  return db.select({ id: accounts.studentId }).from(accounts).where(eq(accounts.username, name)).get()!.id as string;
}

beforeEach(() => {
  db = openDb(":memory:");
  person("boss");
  school = createInstitution(db, "Move College")!.id;
});

describe("moveStudentToInstitution", () => {
  it("puts an individual into an institution and counts a seat", () => {
    const a = person("alice");
    expect(moveStudentToInstitution(db, a, school)).toEqual({ ok: true, institutionName: "Move College" });
    expect(studentsInInstitution(db, school).map((s) => s.id)).toEqual([a]);
  });

  it("refuses when the seats are full", () => {
    setSeatLimit(db, school, 1);
    expect(moveStudentToInstitution(db, person("a"), school).ok).toBe(true);
    expect(moveStudentToInstitution(db, person("b"), school)).toMatchObject({ ok: false });
    expect(studentsInInstitution(db, school)).toHaveLength(1);
  });

  it("refuses an ended institution, an unknown institution, and a student already in one", () => {
    const a = person("a");
    const other = createInstitution(db, "Other College")!.id;
    expect(moveStudentToInstitution(db, a, "nope").ok).toBe(false);
    expect(moveStudentToInstitution(db, a, school).ok).toBe(true);
    expect(moveStudentToInstitution(db, a, other)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Remove them/),
    });
    endInstitutionLicense(db, other);
    expect(moveStudentToInstitution(db, person("c"), other)).toMatchObject({ ok: false });
  });
});

describe("removeStudentFromInstitution", () => {
  it("returns them to individual and names the institution they left", () => {
    const a = person("a");
    moveStudentToInstitution(db, a, school);
    expect(removeStudentFromInstitution(db, a)).toBe("Move College");
    expect(db.select({ s: students.institutionId }).from(students).where(eq(students.id, a)).get()?.s).toBeNull();
    expect(removeStudentFromInstitution(db, a)).toBeNull();
  });
});

describe("People filter by organization", () => {
  it("lists individuals or one institution's students", () => {
    const a = person("a");
    person("b");
    moveStudentToInstitution(db, a, school);
    const names = (scope: string) =>
      listUsers(db, { scope })
        .map((u) => u.username)
        .sort();
    expect(names("individual")).toEqual(["b", "boss"]);
    expect(names(school)).toEqual(["a"]);
    expect(listUsers(db, { scope: school })[0]).toMatchObject({ institutionName: "Move College" });
  });
});
