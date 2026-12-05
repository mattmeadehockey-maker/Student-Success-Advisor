import { describe, expect, it } from "vitest";
import { STATS_TABS, tabFromParam, tabLabel } from "./tabs";

describe("statistics tabs", () => {
  it("has unique ids and starts with Overview", () => {
    expect(new Set(STATS_TABS.map((t) => t.id)).size).toBe(STATS_TABS.length);
    expect(STATS_TABS[0].id).toBe("summary");
    expect(STATS_TABS).toHaveLength(6);
  });

  it("falls back to Overview for a missing or unknown tab", () => {
    expect(tabFromParam(undefined).id).toBe("summary");
    expect(tabFromParam("nonsense").id).toBe("summary");
    expect(tabFromParam("costs").id).toBe("costs");
    expect(tabFromParam(["trends", "costs"]).id).toBe("trends");
  });

  it("sends the old tab ids to where their boxes went", () => {
    expect(tabFromParam("standing").id).toBe("summary");
    expect(tabFromParam("patterns").id).toBe("habits");
    expect(tabFromParam("lost-points").id).toBe("costs");
    expect(tabFromParam("errors").id).toBe("checks");
    expect(tabFromParam("journal").id).toBe("summary");
  });

  it("adds a count to a label only when it is above zero", () => {
    const checks = STATS_TABS.find((t) => t.id === "checks")!;
    expect(tabLabel(checks, { checks: 2 })).toBe("Checks (2)");
    expect(tabLabel(checks, { checks: 0 })).toBe("Checks");
    expect(tabLabel(checks)).toBe("Checks");
  });
});
