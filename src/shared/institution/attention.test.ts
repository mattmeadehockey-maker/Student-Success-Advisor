import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createInstitution, endInstitutionLicense } from "./institutions";
import { setSeatLimit } from "./capacity";
import { institutionAttention, institutionSummaries } from "./attention";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
});

function join(institutionId: string, name: string) {
  const code = createInvite(db, { label: "t", institutionId, now: NOW }).code;
  createAccount(
    db,
    { username: name, email: `${name}@example.com`, passwordHash: "x" },
    { policy: "invite", inviteCode: code, now: NOW },
  );
}

describe("institutionAttention", () => {
  it("is empty for an institution with room", () => {
    createInstitution(db, "Roomy College");
    expect(institutionAttention(db)).toEqual([]);
  });

  it("flags a nearly full institution, then a full one", () => {
    const s = createInstitution(db, "Tight College")!;
    setSeatLimit(db, s.id, 5);
    for (const n of ["a", "b", "c", "d"]) join(s.id, n);
    expect(institutionAttention(db)[0]?.text).toMatch(/nearly full/);
    join(s.id, "e");
    expect(institutionAttention(db)[0]?.text).toMatch(/is full/);
  });

  it("ignores ended institutions", () => {
    const s = createInstitution(db, "Gone College")!;
    setSeatLimit(db, s.id, 1);
    join(s.id, "a");
    endInstitutionLicense(db, s.id);
    expect(institutionAttention(db)).toEqual([]);
  });
});

describe("institutionSummaries", () => {
  it("reports seats and limit per institution", () => {
    const s = createInstitution(db, "Sum College")!;
    setSeatLimit(db, s.id, 10);
    join(s.id, "a");
    expect(institutionSummaries(db).find((x) => x.id === s.id)).toMatchObject({
      name: "Sum College",
      seatsUsed: 1,
      seatLimit: 10,
    });
  });
});
