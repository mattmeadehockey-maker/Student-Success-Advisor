import { beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { schools } from "@/shared/db/schema";
import { createSchool } from "./schools";
import { removeSchoolConnection, saveSchoolConnection, setConnectionStatus, connectionInfo } from "./connections";
import { claimSchoolAi, schoolAiKeyFor } from "./school-ai";

const NOW = new Date("2026-12-13T12:00:00Z");
const KEY = randomBytes(32);
let db: Db;
let school: string;
let member: string;
let loner: string;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
  school = createSchool(db, "Key College")!.id;
  const code = createInvite(db, { label: "t", schoolId: school, now: NOW }).code;
  const a = createAccount(
    db,
    { username: "a", email: "a@example.com", passwordHash: "x" },
    { policy: "invite", inviteCode: code, now: NOW },
  );
  const b = createAccount(
    db,
    { username: "b", email: "b@example.com", passwordHash: "x" },
    { policy: "open", now: NOW },
  );
  if (!a.ok || !b.ok) throw new Error("setup");
  member = a.studentId;
  loner = b.studentId;
});

describe("school AI key", () => {
  it("is used only by the school's own students, and is stored encrypted", () => {
    saveSchoolConnection(db, school, "gemini", { secret: "AIza-school-key-1234567890" }, KEY);
    expect(schoolAiKeyFor(db, member, KEY)?.apiKey).toBe("AIza-school-key-1234567890");
    expect(schoolAiKeyFor(db, loner, KEY)).toBeNull();
    expect(JSON.stringify(connectionInfo(db, school, "gemini"))).not.toContain("AIza");
  });

  it("is not used once it failed its check, was removed, or the license ended", () => {
    saveSchoolConnection(db, school, "gemini", { secret: "AIza-school-key-1234567890" }, KEY);
    setConnectionStatus(db, school, "gemini", "failed");
    expect(schoolAiKeyFor(db, member, KEY)).toBeNull();
    setConnectionStatus(db, school, "gemini", "ok");
    expect(schoolAiKeyFor(db, member, KEY)).not.toBeNull();
    db.update(schools).set({ status: "ended" }).where(eq(schools.id, school)).run();
    expect(schoolAiKeyFor(db, member, KEY)).toBeNull();
    db.update(schools).set({ status: "pilot" }).where(eq(schools.id, school)).run();
    removeSchoolConnection(db, school, "gemini");
    expect(schoolAiKeyFor(db, member, KEY)).toBeNull();
  });

  it("limits each student per month", () => {
    expect(claimSchoolAi(db, member, 2, NOW).ok).toBe(true);
    expect(claimSchoolAi(db, member, 2, NOW).ok).toBe(true);
    expect(claimSchoolAi(db, member, 2, NOW).ok).toBe(false);
    expect(claimSchoolAi(db, loner, 2, NOW).ok).toBe(true);
    expect(claimSchoolAi(db, member, 2, new Date("2027-01-02T12:00:00Z")).ok).toBe(true);
  });
});
