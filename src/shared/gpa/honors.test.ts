import { describe, expect, it } from "vitest";
import { checkHonors, DEFAULT_HONORS, gpaLines, honorLevels, honorsStatus } from "./honors";

describe("honorsStatus", () => {
  it("finds the level reached and the next one", () => {
    const s = honorsStatus(3.55, DEFAULT_HONORS);
    expect(s.earned?.label).toBe("Magna cum laude");
    expect(s.next?.label).toBe("Summa cum laude");
  });
  it("has no level below the lowest, and no next at the top", () => {
    expect(honorsStatus(3.0, DEFAULT_HONORS)).toMatchObject({ earned: null, next: { label: "Cum laude" } });
    expect(honorsStatus(3.9, DEFAULT_HONORS).next).toBeNull();
  });
  it("counts a GPA exactly on the line", () => {
    expect(honorsStatus(3.5, DEFAULT_HONORS).earned?.label).toBe("Magna cum laude");
  });
  it("handles no GPA yet", () => {
    expect(honorsStatus(null, DEFAULT_HONORS)).toEqual({ earned: null, next: DEFAULT_HONORS[0] });
  });
});

describe("checkHonors", () => {
  it("accepts any number of named levels and sorts them lowest first", () => {
    const r = checkHonors([
      { label: "High honors", minGpa: 3.7 },
      { label: "Honors", minGpa: 3.2 },
    ]);
    expect(r).toEqual({
      ok: true,
      levels: [
        { label: "Honors", minGpa: 3.2 },
        { label: "High honors", minGpa: 3.7 },
      ],
    });
  });
  it("treats null as the suggested levels and an empty list as no honors", () => {
    expect(checkHonors(null)).toEqual({ ok: true, levels: null });
    expect(checkHonors([])).toEqual({ ok: true, levels: [] });
  });
  it("rejects bad names, GPAs and repeats", () => {
    expect(checkHonors([{ label: " ", minGpa: 3 }]).ok).toBe(false);
    expect(checkHonors([{ label: "A", minGpa: 5 }]).ok).toBe(false);
    expect(checkHonors([{ label: "A", minGpa: Number.NaN }]).ok).toBe(false);
    expect(
      checkHonors([
        { label: "A", minGpa: 3 },
        { label: "a", minGpa: 3.5 },
      ]).ok,
    ).toBe(false);
    expect(
      checkHonors([
        { label: "A", minGpa: 3 },
        { label: "B", minGpa: 3 },
      ]).ok,
    ).toBe(false);
    expect(checkHonors(Array.from({ length: 9 }, (_, i) => ({ label: `L${i}`, minGpa: 3 + i / 10 }))).ok).toBe(false);
    expect(checkHonors("x").ok).toBe(false);
  });
  it("uses saved levels, the suggested ones when never set, and none when saved empty", () => {
    expect(honorLevels(null)).toBe(DEFAULT_HONORS);
    expect(honorLevels([{ label: "X", minGpa: 3 }])).toHaveLength(1);
    expect(honorLevels([])).toEqual([]);
  });
});

describe("semester GPA lines", () => {
  const lines = [
    { label: "Cum laude", minGpa: 3.5 },
    { label: "Dean's list", minGpa: 3.5, scope: "semester" as const },
  ];
  it("lets a semester line share a GPA with a cumulative one, and keeps its scope", () => {
    expect(checkHonors(lines)).toEqual({ ok: true, levels: lines });
    expect(checkHonors([{ label: "X", minGpa: 3, scope: "cumulative" }])).toEqual({
      ok: true,
      levels: [{ label: "X", minGpa: 3 }],
    });
    expect(checkHonors([{ label: "X", minGpa: 3, scope: "weekly" }]).ok).toBe(false);
  });
  it("leaves semester lines out of the honors levels but not out of the GPA lines", () => {
    expect(honorLevels(lines)).toEqual([lines[0]]);
    expect(gpaLines(lines)).toEqual(lines);
    expect(gpaLines(null)).toBe(DEFAULT_HONORS);
  });
});
