import { describe, expect, it } from "vitest";
import { STATS_TABS, tabFromParam, tabLabel } from "./tabs";

describe("statistics tabs", () => {
  it("has unique ids and starts with Summary", () => {
    expect(new Set(STATS_TABS.map((t) => t.id)).size).toBe(STATS_TABS.length);
    expect(STATS_TABS[0].id).toBe("summary");
  });

  it("falls back to Summary for a missing or unknown tab", () => {
    expect(tabFromParam(undefined).id).toBe("summary");
    expect(tabFromParam("nonsense").id).toBe("summary");
    expect(tabFromParam("patterns").id).toBe("patterns");
    expect(tabFromParam(["trends", "patterns"]).id).toBe("trends");
  });

  it("adds a count to a label only when it is above zero", () => {
    const errors = STATS_TABS.find((t) => t.id === "errors")!;
    expect(tabLabel(errors, { errors: 2 })).toBe("Error check (2)");
    expect(tabLabel(errors, { errors: 0 })).toBe("Error check");
    expect(tabLabel(errors)).toBe("Error check");
  });
});
