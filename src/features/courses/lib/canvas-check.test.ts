import { describe, expect, it } from "vitest";
import { CANVAS_AUTO_SYNC_AFTER_MS } from "@/shared/config";
import { canvasCheck } from "./canvas-check";

const now = Date.UTC(2026, 11, 8, 12);

describe("canvasCheck", () => {
  it("says nothing when the grades agree, or one is missing", () => {
    expect(canvasCheck({ ours: 84.3, canvas: 85, syncedAt: now, now })).toBeNull();
    expect(canvasCheck({ ours: null, canvas: 85, syncedAt: now, now })).toBeNull();
    expect(canvasCheck({ ours: 84.3, canvas: null, syncedAt: now, now })).toBeNull();
  });
  it("calls an old Canvas score stale instead of warning", () => {
    const old = now - CANVAS_AUTO_SYNC_AFTER_MS - 1;
    expect(canvasCheck({ ours: 84.3, canvas: 87.2, syncedAt: old, now })).toEqual({
      kind: "stale",
      canvas: 87.2,
      syncedAt: old,
    });
    expect(canvasCheck({ ours: 84.3, canvas: 87.2, syncedAt: null, now })?.kind).toBe("stale");
  });
  it("warns only when a fresh Canvas score still differs", () => {
    expect(canvasCheck({ ours: 84.3, canvas: 87.2, syncedAt: now - 1000, now })?.kind).toBe("differs");
  });
});
