import { describe, expect, it } from "vitest";
import { expandEvent } from "./occurrences";

const base = { endDate: null, repeatUntil: null } as const;

describe("expandEvent", () => {
  it("returns a one-off event once, whatever the horizon", () => {
    expect(expandEvent({ ...base, date: "2027-01-05", repeat: "none" }, "2026-01-01")).toEqual([
      { ymd: "2027-01-05", startYmd: "2027-01-05" },
    ]);
  });
  it("gives one entry per day of a multi-day event", () => {
    const days = expandEvent(
      { date: "2026-12-30", endDate: "2027-01-01", repeat: "none", repeatUntil: null },
      "2027-06-01",
    );
    expect(days.map((d) => d.ymd)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(new Set(days.map((d) => d.startYmd)).size).toBe(1);
  });
  it("repeats weekly until the end date, inclusive", () => {
    const days = expandEvent(
      { ...base, date: "2026-12-07", repeat: "weekly", repeatUntil: "2026-12-21" },
      "2027-12-01",
    );
    expect(days.map((d) => d.ymd)).toEqual(["2026-12-07", "2026-12-14", "2026-12-21"]);
  });
  it("stops at the horizon when there is no end date", () => {
    const days = expandEvent({ ...base, date: "2026-12-01", repeat: "daily" }, "2026-12-05");
    expect(days).toHaveLength(5);
  });
  it("keeps the day of the month, clamped to short months", () => {
    const days = expandEvent(
      { ...base, date: "2027-01-31", repeat: "monthly", repeatUntil: "2027-04-30" },
      "2028-01-01",
    );
    expect(days.map((d) => d.ymd)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
});
