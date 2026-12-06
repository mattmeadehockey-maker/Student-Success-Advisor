import { describe, expect, it } from "vitest";
import { gradesNotice } from "./freshness";
import { GRADES_STALE_MS } from "@/shared/config";

const NOW = Date.UTC(2026, 11, 5, 12);
const ago = (ms: number) => new Date(NOW - ms);

describe("gradesNotice", () => {
  it("says nothing without a Canvas token", () => {
    expect(gradesNotice({ tokenConfigured: false, lastSyncedAt: null, lastError: null, now: NOW })).toBeNull();
    expect(gradesNotice({ tokenConfigured: false, lastSyncedAt: ago(9e9), lastError: "x", now: NOW })).toBeNull();
  });

  it("says nothing when grades synced within a day", () => {
    expect(
      gradesNotice({ tokenConfigured: true, lastSyncedAt: ago(GRADES_STALE_MS - 1), lastError: null, now: NOW }),
    ).toBeNull();
  });

  it("warns when they are older than a day, never synced, or the last try failed", () => {
    const old = ago(GRADES_STALE_MS + 1);
    expect(gradesNotice({ tokenConfigured: true, lastSyncedAt: old, lastError: null, now: NOW })).toEqual({
      kind: "stale",
      at: old,
    });
    expect(gradesNotice({ tokenConfigured: true, lastSyncedAt: null, lastError: null, now: NOW })).toEqual({
      kind: "never",
      at: null,
    });
    expect(gradesNotice({ tokenConfigured: true, lastSyncedAt: null, lastError: "bad", now: NOW })?.kind).toBe(
      "failed",
    );
    const recent = ago(1000);
    expect(gradesNotice({ tokenConfigured: true, lastSyncedAt: recent, lastError: "bad", now: NOW })).toEqual({
      kind: "failed",
      at: recent,
    });
  });
});
