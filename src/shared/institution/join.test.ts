import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution, endInstitutionLicense } from "./institutions";
import { inviteInstitutionName, joinInfo } from "./join";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
});

describe("joinInfo", () => {
  it("knows a live institution, and says SSO is not ready until it is saved", () => {
    const s = createInstitution(db, "Join College")!;
    expect(joinInfo(db, s.id)).toEqual({ id: s.id, name: "Join College", ssoReady: false });
  });

  it("returns null for an unknown or ended institution", () => {
    const s = createInstitution(db, "Gone College")!;
    endInstitutionLicense(db, s.id);
    expect(joinInfo(db, s.id)).toBeNull();
    expect(joinInfo(db, "nope")).toBeNull();
  });
});

describe("inviteInstitutionName", () => {
  it("names the institution a usable code belongs to, without spending it", () => {
    const s = createInstitution(db, "Code College")!;
    const { code } = createInvite(db, { label: "t", institutionId: s.id, now: NOW });
    expect(inviteInstitutionName(db, code, NOW)).toBe("Code College");
    expect(inviteInstitutionName(db, code, NOW)).toBe("Code College");
  });

  it("is null for an ordinary code, a wrong code, and an expired code", () => {
    const s = createInstitution(db, "Old College")!;
    const plain = createInvite(db, { label: "t", now: NOW }).code;
    const old = createInvite(db, { label: "t", institutionId: s.id, days: 1, now: NOW }).code;
    expect(inviteInstitutionName(db, plain, NOW)).toBeNull();
    expect(inviteInstitutionName(db, "AAAA-BBBB-CCCC", NOW)).toBeNull();
    expect(inviteInstitutionName(db, old, new Date("2026-12-20T00:00:00Z"))).toBeNull();
  });
});
