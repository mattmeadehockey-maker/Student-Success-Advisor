import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { findStudents, outcomeCounts, recentLog, studentIdsInStage } from "./admin-queries";
import { refreshSegment } from "./segments";
import { getKindOverrides, setKindOverride } from "./settings";
import { insertSend } from "./store";

const NOW = new Date("2026-12-11T15:00:00Z");
let db: Db;
let sid: string;

beforeEach(() => {
  db = openDb(":memory:");
  const r = createAccount(db, { username: "annabel", email: "ann@example.com", passwordHash: "x" });
  if (!r.ok) throw new Error(r.message);
  sid = r.studentId;
});

describe("admin email queries", () => {
  it("logs newest first and counts outcomes and hold-back reasons", () => {
    insertSend(db, {
      studentId: sid,
      kind: "winback",
      dedupeKey: "a",
      status: "sent",
      subject: "Hi",
      at: new Date(NOW.getTime() - 5000),
    });
    insertSend(db, {
      studentId: sid,
      kind: "winback",
      dedupeKey: "b",
      status: "skipped",
      skipReason: "budget",
      at: NOW,
    });
    insertSend(db, {
      studentId: sid,
      kind: "winback",
      dedupeKey: "c",
      status: "skipped",
      skipReason: "budget",
      at: NOW,
    });
    expect(recentLog(db).map((r) => r.dedupeKey ?? r.status)[0]).toBe("skipped");
    expect(recentLog(db, { studentId: sid, limit: 1 })).toHaveLength(1);
    const c = outcomeCounts(db, 7, NOW);
    expect(c.byStatus).toEqual({ sent: 1, skipped: 2 });
    expect(c.reasons).toEqual([{ reason: "budget", n: 2 }]);
  });

  it("finds a student by part of a name, needs four characters, and lists a stage", () => {
    expect(findStudents(db, "nabe").map((s) => s.username)).toEqual(["annabel"]);
    expect(findStudents(db, "an")).toEqual([]);
    refreshSegment(db, sid, NOW);
    expect(studentIdsInStage(db, "new").concat(studentIdsInStage(db, "stalled_setup"))).toContain(sid);
  });

  it("saves a kind's overrides and clears them again", () => {
    setKindOverride(db, "winback", { enabled: false, minGapHours: 72, maxPerWindow: 1, windowDays: 30 });
    expect(getKindOverrides(db).winback).toEqual({ enabled: false, minGapHours: 72, maxPerWindow: 1, windowDays: 30 });
    setKindOverride(db, "winback", { enabled: true });
    expect(getKindOverrides(db).winback).toEqual({
      enabled: true,
      minGapHours: null,
      maxPerWindow: null,
      windowDays: null,
    });
  });
});
