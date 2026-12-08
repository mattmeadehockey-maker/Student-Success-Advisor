import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { healthEvents } from "@/shared/db/schema";
import { healthSummary, HEALTH_KEEP_DAYS, logHealth, pruneHealth, recentFailures } from "./log";

const NOW = new Date("2026-12-08T12:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000);

describe("health log", () => {
  it("counts the last 24 hours and 7 days per kind, and finds the newest failure", () => {
    const db = openDb(":memory:");
    logHealth(db, { kind: "email", ok: true, source: "verify" }, ago(1));
    logHealth(db, { kind: "email", ok: false, source: "reset", detail: "Resend 403" }, ago(2));
    logHealth(db, { kind: "email", ok: false, source: "verify", detail: "old" }, ago(48));
    logHealth(db, { kind: "email", ok: true, source: "verify" }, ago(24 * 9)); // outside the week
    const email = healthSummary(db, NOW).find((s) => s.kind === "email")!;
    expect([email.ok24, email.failed24, email.ok7, email.failed7]).toEqual([1, 1, 1, 2]);
    expect(email.lastFailure).toMatchObject({ source: "reset", detail: "Resend 403" });
    expect(healthSummary(db, NOW).find((s) => s.kind === "ai")).toMatchObject({
      ok7: 0,
      failed7: 0,
      lastFailure: null,
    });
  });

  it("stores no detail for successes and trims long ones", () => {
    const db = openDb(":memory:");
    logHealth(db, { kind: "sync", ok: true, source: "canvas", detail: "ignored" }, NOW);
    logHealth(db, { kind: "sync", ok: false, source: "canvas", detail: "x".repeat(500) }, NOW);
    const rows = db.select().from(healthEvents).all();
    expect(rows.find((r) => r.ok)!.detail).toBeNull();
    expect(rows.find((r) => !r.ok)!.detail).toHaveLength(160);
  });

  it("prunes lines older than the keep period and lists failures newest first", () => {
    const db = openDb(":memory:");
    logHealth(
      db,
      { kind: "error", ok: false, source: "old" },
      new Date(NOW.getTime() - (HEALTH_KEEP_DAYS + 1) * 86_400_000),
    );
    logHealth(db, { kind: "error", ok: false, source: "a" }, ago(3));
    logHealth(db, { kind: "ai", ok: false, source: "b" }, ago(1));
    expect(pruneHealth(db, NOW)).toBe(1);
    expect(recentFailures(db).map((r) => r.source)).toEqual(["b", "a"]);
  });

  it("never throws", () => {
    const db = openDb(":memory:");
    db.$client.close();
    expect(() => logHealth(db, { kind: "error", ok: false, source: "x" })).not.toThrow();
    expect(pruneHealth(db)).toBe(0);
  });
});
