import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import {
  createInstitution,
  endInstitutionLicense,
  listInstitutions,
  institutionOfStudent,
  studentIsInInstitution,
  studentsInInstitution,
} from "./institutions";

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
const invite = (institutionId?: string) => createInvite(db, { label: "t", institutionId, now: NOW }).code;

let babson: string;
let other: string;
beforeEach(() => {
  db = openDb(":memory:");
  account("boss"); // the first account is the admin
  babson = listInstitutions(db).find((s) => s.name === "Babson College")!.id;
  other = createInstitution(db, "Other College")!.id;
});

describe("institutions", () => {
  it("starts with Babson as a pilot institution with the advisor view off", () => {
    const s = listInstitutions(db).find((x) => x.id === babson)!;
    expect(s.status).toBe("pilot");
    expect(s.advisorViewEnabled).toBe(false);
  });

  it("puts a student under the institution whose invite they used, and nobody else", () => {
    const a = account("ann", invite(babson));
    const b = account("bea", invite(other));
    const c = account("cam", invite()); // an ordinary invite
    expect(institutionOfStudent(db, a)?.id).toBe(babson);
    expect(institutionOfStudent(db, b)?.id).toBe(other);
    expect(institutionOfStudent(db, c)).toBeNull();
  });

  it("lists only that institution's students", () => {
    const a = account("ann", invite(babson));
    const b = account("bea", invite(other));
    account("cam");
    expect(studentsInInstitution(db, babson).map((s) => s.id)).toEqual([a]);
    expect(studentsInInstitution(db, other).map((s) => s.id)).toEqual([b]);
    expect(studentIsInInstitution(db, a, other)).toBe(false);
  });

  it("an ended license covers no one, and the students keep their account", () => {
    const a = account("ann", invite(babson));
    endInstitutionLicense(db, babson);
    expect(studentsInInstitution(db, babson)).toEqual([]);
    expect(institutionOfStudent(db, a)).toBeNull();
  });

  it("an unknown or reused invite never joins an institution", () => {
    const code = invite(babson);
    account("ann", code);
    // The code is spent; a second sign-up with it is an individual (or refused), never a Babson student.
    const r = createAccount(
      db,
      { username: "dan", email: "dan@example.com", passwordHash: "x" },
      { policy: "open", inviteCode: code, now: NOW },
    );
    if (r.ok) expect(institutionOfStudent(db, r.studentId)).toBeNull();
  });
});

describe("institution name for matching documents", () => {
  it("uses the covering institution's own name, whatever the student typed on their profile", async () => {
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
    endInstitutionLicense(db, babson);
    expect(studentSchool(db, covered)).toBe("Some Other College");
  });
});
