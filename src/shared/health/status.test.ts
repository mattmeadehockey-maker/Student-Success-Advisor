import { describe, expect, it } from "vitest";
import { HEALTH_KINDS } from "@/shared/db/schema";
import type { KindSummary } from "./log";
import { healthTiles, summaryLine, type ServerFacts } from "./status";

const NOW = new Date("2026-12-08T12:00:00Z");
const quiet = (over: Partial<Record<(typeof HEALTH_KINDS)[number], Partial<KindSummary>>> = {}): KindSummary[] =>
  HEALTH_KINDS.map((kind) => ({ kind, ok24: 0, failed24: 0, ok7: 0, failed7: 0, lastFailure: null, ...over[kind] }));
const facts: ServerFacts = { newestBackup: "2026-12-08", diskFree: 0.6, emailConfigured: true, production: true };
const tile = (t: ReturnType<typeof healthTiles>, key: string) => t.find((x) => x.key === key)!;

describe("healthTiles", () => {
  it("is all green when nothing is wrong", () => {
    const t = healthTiles(quiet(), facts, NOW);
    expect(t.every((x) => x.level === "good")).toBe(true);
    expect(t.every((x) => x.hint === "")).toBe(true);
    expect(summaryLine(t)).toBe("Everything is running normally.");
  });

  it("goes amber then red as backups age", () => {
    const at = (d: string) => tile(healthTiles(quiet(), { ...facts, newestBackup: d }, NOW), "backups");
    expect(at("2026-12-07").level).toBe("good");
    expect(at("2026-12-06").level).toBe("warn");
    expect(at("2026-12-05").level).toBe("bad");
    expect(tile(healthTiles(quiet(), { ...facts, newestBackup: null }, NOW), "backups").level).toBe("bad");
  });

  it("warns on low disk and skips the tile when unknown", () => {
    expect(tile(healthTiles(quiet(), { ...facts, diskFree: 0.2 }, NOW), "disk").level).toBe("warn");
    expect(tile(healthTiles(quiet(), { ...facts, diskFree: 0.05 }, NOW), "disk").level).toBe("bad");
    expect(healthTiles(quiet(), { ...facts, diskFree: null }, NOW).some((x) => x.key === "disk")).toBe(false);
  });

  it("rates email failures by share and flags a missing key in production only", () => {
    const some = healthTiles(quiet({ email: { ok24: 4, failed24: 2 } }), facts, NOW);
    expect(tile(some, "email").level).toBe("warn");
    const most = healthTiles(quiet({ email: { ok24: 1, failed24: 5 } }), facts, NOW);
    expect(tile(most, "email").level).toBe("bad");
    const noKey = { ...facts, emailConfigured: false };
    expect(tile(healthTiles(quiet(), noKey, NOW), "email").level).toBe("bad");
    expect(tile(healthTiles(quiet(), { ...noKey, production: false }, NOW), "email").level).toBe("good");
  });

  it("flags many failed sign-ins and counts errors", () => {
    const t = healthTiles(quiet({ signin: { ok24: 3, failed24: 25 }, error: { failed24: 6 } }), facts, NOW);
    expect(tile(t, "signin").level).toBe("warn");
    expect(tile(t, "errors").level).toBe("bad");
    expect(summaryLine(t)).toBe("1 thing needs attention now.");
  });
});

describe("off-site backup tile", () => {
  const good = { ...facts, newestBackup: "2026-12-09" };
  const NOW9 = new Date("2026-12-09T12:00:00Z");
  const backups = (f: ServerFacts) => tile(healthTiles(quiet(), f, NOW9), "backups");

  it("is silent about it in old facts, nudges when none is set up, and confirms a fresh one", () => {
    expect(backups(good).hint).toBe("");
    expect(backups({ ...good, offsite: null }).hint).toMatch(/No off-site copy yet/);
    expect(backups({ ...good, offsite: { lastOkDay: "2026-12-09", failure: null } }).hint).toBe(
      "Off-site copy: today.",
    );
  });

  it("goes amber when the off-site copy falls two days behind, with the reason", () => {
    const t = backups({ ...good, offsite: { lastOkDay: "2026-12-06", failure: "403" } });
    expect(t.level).toBe("warn");
    expect(t.headline).toBe("Off-site copy is behind");
    expect(t.hint).toContain("403");
  });
});
