import { describe, expect, it } from "vitest";
import { USAGE_FEATURES, LEGACY_FEATURES, READABLE_FEATURES, USAGE_LABELS, VIEW_FEATURES } from "./usage";

describe("the feature list", () => {
  it("no longer offers plan, still reads it for old rows, and labels every feature", () => {
    expect(USAGE_FEATURES).not.toContain("plan");
    expect(LEGACY_FEATURES).toContain("plan");
    for (const f of READABLE_FEATURES) expect(USAGE_LABELS[f], f).toBeTruthy();
    for (const f of VIEW_FEATURES) expect(USAGE_FEATURES).toContain(f);
    expect(new Set(USAGE_FEATURES).size).toBe(USAGE_FEATURES.length);
  });

  it("counts what the redesign bets on", () => {
    for (const f of ["what-if", "gpa", "notifications", "library", "saved-chat", "digest", "calendar-feed", "invite"])
      expect(USAGE_FEATURES, f).toContain(f);
  });
});
