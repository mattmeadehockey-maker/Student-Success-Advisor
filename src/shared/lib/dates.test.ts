import { describe, expect, it } from "vitest";
import {
  addDays,
  instantInTz,
  isValidTime,
  isValidYmd,
  resolveTermWeek,
  timeInTz,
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

describe("wall-clock to instant", () => {
  it("converts a New York local time across DST", () => {
    // EDT (UTC−4) in September, EST (UTC−5) in December.
    expect(instantInTz("2026-09-15", "23:59", "America/New_York").toISOString()).toBe("2026-09-16T03:59:00.000Z");
    expect(instantInTz("2026-12-03", "10:00", "America/New_York").toISOString()).toBe("2026-12-03T15:00:00.000Z");
    // The day clocks fall back (Nov 1 2026): 23:59 is EST.
    expect(instantInTz("2026-11-01", "23:59", "America/New_York").toISOString()).toBe("2026-11-02T04:59:00.000Z");
  });

  it("round-trips through ymdInTz and timeInTz", () => {
    for (const tz of ["America/Los_Angeles", "Europe/London", "Asia/Kolkata", "UTC"]) {
      const t = instantInTz("2026-03-29", "09:30", tz);
      expect(ymdInTz(t, tz)).toBe("2026-03-29");
      expect(timeInTz(t, tz)).toBe("09:30");
    }
  });

  it("validates days and times", () => {
    expect(isValidYmd("2026-02-28")).toBe(true);
    expect(isValidYmd("2026-02-30")).toBe(false);
    expect(isValidYmd("2026-2-3")).toBe(false);
    expect(isValidYmd(null)).toBe(false);
    expect(isValidTime("23:59")).toBe(true);
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("9:00")).toBe(false);
  });
});

describe("resolveTermWeek", () => {
  it("counts weeks from the Monday of the semester-start week", () => {
    // Term starts Wed Aug 26 2026; week 1 is Aug 24–30.
    expect(resolveTermWeek("2026-08-26", 1, "fri")).toBe("2026-08-28");
    expect(resolveTermWeek("2026-08-26", 1, "mon")).toBe("2026-08-24");
    expect(resolveTermWeek("2026-08-26", 7, "thu")).toBe("2026-10-08");
  });

  it("assumes Friday when no weekday is given", () => {
    expect(resolveTermWeek("2026-08-24", 2, null)).toBe("2026-09-04");
  });
});
