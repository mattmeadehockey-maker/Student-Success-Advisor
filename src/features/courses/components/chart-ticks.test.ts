import { describe, expect, it } from "vitest";
import { niceTicks, weekTicks } from "./chart-ticks";

describe("niceTicks", () => {
  it("rounds a narrow range to a small even step", () => {
    expect(niceTicks(92.3, 98.7)).toEqual({ lo: 92, hi: 100, ticks: [92, 94, 96, 98, 100] });
    expect(niceTicks(93.1, 96.2)).toEqual({ lo: 93, hi: 97, ticks: [93, 94, 95, 96, 97] });
  });
  it("uses a bigger step for a wider range", () => {
    const r = niceTicks(71.5, 99.2);
    expect(r.ticks).toEqual([70, 75, 80, 85, 90, 95, 100]);
  });
  it("stays inside the floor and ceiling", () => {
    expect(niceTicks(-3, 104, 0, 100)).toMatchObject({ lo: 0, hi: 100 });
  });
});

describe("weekTicks", () => {
  it("puts ticks on Mondays, weekly for a short span", () => {
    // Sat Aug 29 2026 to Mon Oct 12 2026, New York.
    const t0 = Date.UTC(2026, 7, 29, 16);
    const t1 = Date.UTC(2026, 9, 12, 16);
    const ticks = weekTicks(t0, t1, "America/New_York");
    const day = (t: number) =>
      new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(new Date(t));
    expect(ticks.every((t) => day(t) === "Mon")).toBe(true);
    expect(ticks).toHaveLength(7);
  });
  it("spaces ticks out for a long span", () => {
    const t0 = Date.UTC(2026, 0, 5, 16);
    const t1 = Date.UTC(2026, 4, 20, 16);
    const ticks = weekTicks(t0, t1, "UTC");
    expect(ticks[1] - ticks[0]).toBe(14 * 86_400_000);
  });
});
