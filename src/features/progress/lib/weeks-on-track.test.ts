import { describe, expect, it } from "vitest";
import { weeksOnTrack, type DueItem } from "./weeks-on-track";

// Wed 2026-12-09 12:00 UTC. Weeks run Monday to Sunday: this week is Dec 7-13, last week Nov 30-Dec 6.
const NOW = new Date("2026-12-09T12:00:00Z");
const at = (ymd: string, status: DueItem["status"] = "graded", extra: Partial<DueItem> = {}): DueItem => ({
  dueAt: new Date(`${ymd}T17:00:00Z`),
  status,
  ...extra,
});

describe("weeksOnTrack", () => {
  it("counts finished weeks in a row where everything due was handed in", () => {
    const items = [at("2026-12-02"), at("2026-12-03", "submitted"), at("2026-11-25"), at("2026-11-17")];
    expect(weeksOnTrack(items, NOW, "UTC")).toBe(3);
  });

  it("stops at a week with something missing", () => {
    const items = [at("2026-12-02"), at("2026-11-25", "missing"), at("2026-11-24"), at("2026-11-18")];
    expect(weeksOnTrack(items, NOW, "UTC")).toBe(1);
  });

  it("does not count the current week, and ignores later weeks", () => {
    expect(weeksOnTrack([at("2026-12-08"), at("2026-12-20")], NOW, "UTC")).toBe(0);
    expect(weeksOnTrack([at("2026-12-08", "missing"), at("2026-12-02")], NOW, "UTC")).toBe(1);
  });

  it("skips empty weeks without breaking or adding to the run", () => {
    // Nothing due the week of Nov 23; the run goes over it.
    expect(weeksOnTrack([at("2026-12-02"), at("2026-11-17")], NOW, "UTC")).toBe(2);
    expect(weeksOnTrack([], NOW, "UTC")).toBe(0);
  });

  it("ignores excused work, extra credit and work not marked either way", () => {
    const items = [
      at("2026-12-02"),
      at("2026-12-03", "excused"),
      at("2026-12-04", "missing", { isExtraCredit: true }),
      at("2026-11-25", "upcoming"),
      at("2026-11-17"),
    ];
    expect(weeksOnTrack(items, NOW, "UTC")).toBe(2);
  });

  it("treats a score as handed in even when the status was never updated", () => {
    expect(weeksOnTrack([at("2026-12-02", "upcoming", { score: 9 })], NOW, "UTC")).toBe(1);
  });

  it("draws the week boundary in the student's time zone", () => {
    // Sunday 2026-12-06 23:30 in New York is already Monday (this week) in UTC.
    const sundayNight = { dueAt: new Date("2026-12-07T04:30:00Z"), status: "graded" as const };
    const earlier = at("2026-11-25");
    expect(weeksOnTrack([sundayNight, earlier], NOW, "America/New_York")).toBe(2);
    expect(weeksOnTrack([sundayNight, earlier], NOW, "UTC")).toBe(1);
  });

  it("looks back at most a year", () => {
    const items = Array.from({ length: 80 }, (_, i) => ({
      dueAt: new Date(NOW.getTime() - (i + 1) * 7 * 86_400_000),
      status: "graded" as const,
    }));
    expect(weeksOnTrack(items, NOW, "UTC")).toBe(52);
  });
});
