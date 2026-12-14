import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createSchool, endSchoolLicense } from "./schools";
import { inviteSchoolName, joinInfo } from "./join";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
});

describe("joinInfo", () => {
  it("knows a live school, and says SSO is not ready until it is saved", () => {
    const s = createSchool(db, "Join College")!;
    expect(joinInfo(db, s.id)).toEqual({ id: s.id, name: "Join College", ssoReady: false });
  });

  it("returns null for an unknown or ended school", () => {
    const s = createSchool(db, "Gone College")!;
    endSchoolLicense(db, s.id);
    expect(joinInfo(db, s.id)).toBeNull();
    expect(joinInfo(db, "nope")).toBeNull();
  });
});

describe("inviteSchoolName", () => {
  it("names the school a usable code belongs to, without spending it", () => {
    const s = createSchool(db, "Code College")!;
    const { code } = createInvite(db, { label: "t", schoolId: s.id, now: NOW });
    expect(inviteSchoolName(db, code, NOW)).toBe("Code College");
    expect(inviteSchoolName(db, code, NOW)).toBe("Code College");
  });

  it("is null for an ordinary code, a wrong code, and an expired code", () => {
    const s = createSchool(db, "Old College")!;
    const plain = createInvite(db, { label: "t", now: NOW }).code;
    const old = createInvite(db, { label: "t", schoolId: s.id, days: 1, now: NOW }).code;
    expect(inviteSchoolName(db, plain, NOW)).toBeNull();
    expect(inviteSchoolName(db, "AAAA-BBBB-CCCC", NOW)).toBeNull();
    expect(inviteSchoolName(db, old, new Date("2026-12-20T00:00:00Z"))).toBeNull();
  });
});
