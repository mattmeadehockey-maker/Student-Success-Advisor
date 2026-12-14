import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { createSchool, endSchoolLicense } from "./schools";
import { setSeatLimit } from "./capacity";
import { schoolAttention, schoolSummaries } from "./attention";

const NOW = new Date("2026-12-13T12:00:00Z");
let db: Db;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
});

function join(schoolId: string, name: string) {
  const code = createInvite(db, { label: "t", schoolId, now: NOW }).code;
  createAccount(
    db,
    { username: name, email: `${name}@example.com`, passwordHash: "x" },
    { policy: "invite", inviteCode: code, now: NOW },
  );
}

describe("schoolAttention", () => {
  it("is empty for a school with room", () => {
    createSchool(db, "Roomy College");
    expect(schoolAttention(db)).toEqual([]);
  });

  it("flags a nearly full school, then a full one", () => {
    const s = createSchool(db, "Tight College")!;
    setSeatLimit(db, s.id, 5);
    for (const n of ["a", "b", "c", "d"]) join(s.id, n);
    expect(schoolAttention(db)[0]?.text).toMatch(/nearly full/);
    join(s.id, "e");
    expect(schoolAttention(db)[0]?.text).toMatch(/is full/);
  });

  it("ignores ended schools", () => {
    const s = createSchool(db, "Gone College")!;
    setSeatLimit(db, s.id, 1);
    join(s.id, "a");
    endSchoolLicense(db, s.id);
    expect(schoolAttention(db)).toEqual([]);
  });
});

describe("schoolSummaries", () => {
  it("reports seats and limit per school", () => {
    const s = createSchool(db, "Sum College")!;
    setSeatLimit(db, s.id, 10);
    join(s.id, "a");
    expect(schoolSummaries(db).find((x) => x.id === s.id)).toMatchObject({
      name: "Sum College",
      seatsUsed: 1,
      seatLimit: 10,
    });
  });
});
