import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  dueLabel,
  formatDay,
  isValidMonth,
  monthGrid,
  startOfWeek,
  weekdayIndex,
  ymdInTz,
} from "./dates";

const NY = "America/New_York";

describe("ymdInTz", () => {
  it("uses the given zone, not the server's", () => {
    // 03:30 UTC on Dec 3 is still Dec 2 in New York, Dec 3 in Tokyo.
    const instant = new Date("2026-12-03T03:30:00Z");
    expect(ymdInTz(instant, NY)).toBe("2026-12-02");
    expect(ymdInTz(instant, "Asia/Tokyo")).toBe("2026-12-03");
  });
});

describe("day arithmetic", () => {
  it("adds days across month and DST boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02"); // US DST ends Nov 1
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts days between", () => {
    expect(daysBetween("2026-12-02", "2026-12-03")).toBe(1);
    expect(daysBetween("2026-12-02", "2026-11-30")).toBe(-2);
    expect(daysBetween("2026-10-31", "2026-11-02")).toBe(2);
  });

  it("finds Monday-start weeks", () => {
    expect(weekdayIndex("2026-12-02")).toBe(2); // Wednesday
    expect(weekdayIndex("2026-12-06")).toBe(6); // Sunday
    expect(startOfWeek("2026-12-06")).toBe("2026-11-30");
    expect(startOfWeek("2026-11-30")).toBe("2026-11-30");
  });

  it("formats a day without zone drift", () => {
    expect(formatDay("2026-12-03")).toBe("Thu, Dec 3");
  });
});

describe("dueLabel", () => {
  const now = new Date("2026-12-02T17:00:00Z"); // Wed noon in New York
  it("describes due dates relative to today in the zone", () => {
    expect(dueLabel(new Date("2026-12-02T15:00:00Z"), now, NY)).toBe("Overdue");
    expect(dueLabel(new Date("2026-12-03T04:59:00Z"), now, NY)).toBe("Due today 11:59 PM");
    expect(dueLabel(new Date("2026-12-03T15:00:00Z"), now, NY)).toBe("Due tomorrow");
    expect(dueLabel(new Date("2026-12-04T15:00:00Z"), now, NY)).toBe("Due Fri");
    expect(dueLabel(new Date("2026-12-14T15:00:00Z"), now, NY)).toBe("Due Dec 14");
  });
});

describe("months", () => {
  it("validates and steps months", () => {
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth(undefined)).toBe(false);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });

  it("builds a Monday-start grid covering the month", () => {
    const grid = monthGrid("2026-12"); // Dec 1 2026 is a Tuesday; Dec 31 a Thursday
    expect(grid[0][0]).toBe("2026-11-30");
    expect(grid.at(-1)!.at(-1)).toBe("2027-01-03");
    expect(grid).toHaveLength(5);
    expect(grid.every((w) => w.length === 7)).toBe(true);
  });
});
