import { describe, expect, it } from "vitest";
import { goalsRing, hoursRing, onTimeRing } from "./rings";

describe("goalsRing", () => {
  it("counts courses whose projection reaches the goal", () => {
    const r = goalsRing([
      { projectedPercent: 88, goalPercent: 87 },
      { projectedPercent: 82, goalPercent: 87 },
      { projectedPercent: null, goalPercent: 90 },
    ]);
    expect(r.met).toBe(1);
    expect(r.total).toBe(2);
    expect(r.display).toBe("1 of 2");
  });
  it("shows a dash with nothing to measure", () => {
    expect(goalsRing([]).display).toBe("—");
  });
});

describe("hoursRing", () => {
  it("fills against the busy line and caps at 1", () => {
    expect(hoursRing(9, 18).fraction).toBe(0.5);
    const busy = hoursRing(25, 18);
    expect(busy.fraction).toBe(1);
    expect(busy.over).toBe(true);
  });
});

describe("onTimeRing", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const d = (s: string) => new Date(s);
  it("counts only work due in the window", () => {
    const r = onTimeRing(
      [
        { dueAt: d("2026-12-01T00:00:00Z"), submittedAt: d("2026-11-30T00:00:00Z") },
        { dueAt: d("2026-12-02T00:00:00Z"), submittedAt: d("2026-12-03T00:00:00Z") },
        { dueAt: d("2026-12-03T00:00:00Z"), submittedAt: null },
        { dueAt: d("2026-09-01T00:00:00Z"), submittedAt: null },
        { dueAt: d("2026-12-20T00:00:00Z"), submittedAt: null },
      ],
      now,
    );
    expect(r.total).toBe(3);
    expect(r.onTime).toBe(1);
    expect(r.display).toBe("33%");
  });
});
