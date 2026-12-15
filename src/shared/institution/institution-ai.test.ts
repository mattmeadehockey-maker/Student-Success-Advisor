import { beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { openDb, type Db } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { createInvite } from "@/shared/auth/invites";
import { institutions } from "@/shared/db/schema";
import { createInstitution } from "./institutions";
import {
  removeInstitutionConnection,
  saveInstitutionConnection,
  setConnectionStatus,
  connectionInfo,
} from "./connections";
import { claimInstitutionAi, institutionAiKeyFor } from "./institution-ai";

const NOW = new Date("2026-12-13T12:00:00Z");
const KEY = randomBytes(32);
let db: Db;
let school: string;
let member: string;
let loner: string;

beforeEach(() => {
  db = openDb(":memory:");
  createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
  school = createInstitution(db, "Key College")!.id;
  const code = createInvite(db, { label: "t", institutionId: school, now: NOW }).code;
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

describe("institution AI key", () => {
  it("is used only by the institution's own students, and is stored encrypted", () => {
    saveInstitutionConnection(db, school, "gemini", { secret: "AIza-institution-key-1234567890" }, KEY);
    expect(institutionAiKeyFor(db, member, KEY)?.apiKey).toBe("AIza-institution-key-1234567890");
    expect(institutionAiKeyFor(db, loner, KEY)).toBeNull();
    expect(JSON.stringify(connectionInfo(db, school, "gemini"))).not.toContain("AIza");
  });

  it("is not used once it failed its check, was removed, or the license ended", () => {
    saveInstitutionConnection(db, school, "gemini", { secret: "AIza-institution-key-1234567890" }, KEY);
    setConnectionStatus(db, school, "gemini", "failed");
    expect(institutionAiKeyFor(db, member, KEY)).toBeNull();
    setConnectionStatus(db, school, "gemini", "ok");
    expect(institutionAiKeyFor(db, member, KEY)).not.toBeNull();
    db.update(institutions).set({ status: "ended" }).where(eq(institutions.id, school)).run();
    expect(institutionAiKeyFor(db, member, KEY)).toBeNull();
    db.update(institutions).set({ status: "pilot" }).where(eq(institutions.id, school)).run();
    removeInstitutionConnection(db, school, "gemini");
    expect(institutionAiKeyFor(db, member, KEY)).toBeNull();
  });

  it("limits each student per month", () => {
    expect(claimInstitutionAi(db, member, 2, NOW).ok).toBe(true);
    expect(claimInstitutionAi(db, member, 2, NOW).ok).toBe(true);
    expect(claimInstitutionAi(db, member, 2, NOW).ok).toBe(false);
    expect(claimInstitutionAi(db, loner, 2, NOW).ok).toBe(true);
    expect(claimInstitutionAi(db, member, 2, new Date("2027-01-02T12:00:00Z")).ok).toBe(true);
  });
});
