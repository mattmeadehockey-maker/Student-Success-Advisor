import { describe, expect, it } from "vitest";
import { changeWords, gradeChange } from "./grade-change";

const DAY = 24 * 60 * 60 * 1000;
const pt = (daysAgo: number, percent: number) => ({ t: 100 * DAY - daysAgo * DAY, percent });

describe("gradeChange", () => {
  it("needs two points over at least three days", () => {
    expect(gradeChange([])).toBeNull();
    expect(gradeChange([pt(0, 80)])).toBeNull();
    expect(gradeChange([pt(1, 80), pt(0, 85)])).toBeNull();
  });

  it("compares with the newest point at least two weeks old", () => {
    const c = gradeChange([pt(30, 70), pt(15, 78), pt(5, 80), pt(0, 80.1)])!;
    expect(c).toMatchObject({ direction: "up", points: 2.1, days: 15 });
    expect(changeWords(c)).toBe("Up 2.10 pts in 2 weeks");
  });

  it("falls back to the first point on a short history", () => {
    const c = gradeChange([pt(6, 90), pt(0, 86)])!;
    expect(c).toMatchObject({ direction: "down", points: 4, days: 6 });
    expect(changeWords(c)).toBe("Down 4.00 pts in 6 days");
  });

  it("calls small moves steady", () => {
    const c = gradeChange([pt(20, 88), pt(0, 88.3)])!;
    expect(c.direction).toBe("steady");
    expect(changeWords(c)).toBe("Steady over 3 weeks");
  });
});
