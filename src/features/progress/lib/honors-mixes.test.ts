import { describe, expect, it } from "vitest";
import { DEFAULT_HONORS, DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { classesFor, creditsLeft, gradeMixes, groupByLevel, sensitivityTable } from "./honors-mixes";

const LETTERS = ["A", "A-", "B+", "B", "B-"];

describe("credits and classes", () => {
  it("counts what is left after earned and in-progress credits", () => {
    expect(creditsLeft(128, 95, 14)).toBe(19);
    expect(creditsLeft(128, 120, 14)).toBe(0);
    expect(creditsLeft(null, 95, 14)).toBeNull();
  });
  it("rounds classes up", () => {
    expect(classesFor(19, 4)).toBe(5);
    expect(classesFor(20, 4)).toBe(5);
    expect(classesFor(0, 4)).toBe(0);
  });
});

describe("gradeMixes", () => {
  // 80 credits at exactly 3.5 (280 points).
  const base = { credits: 80, qualityPoints: 280 };

  it("lists each combination once, best first", () => {
    const m = gradeMixes(base, 3, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS);
    expect(m).toHaveLength(35); // 5 letters in 3 classes, order ignored
    expect(m[0].letters).toEqual(["A", "A", "A"]);
    expect(m[0].gpa).toBe(Math.round(((280 + 4 * 12) / 92) * 100) / 100);
    expect(m.at(-1)!.letters).toEqual(["B-", "B-", "B-"]);
    for (let i = 1; i < m.length; i++) expect(m[i].gpa).toBeLessThanOrEqual(m[i - 1].gpa);
  });

  it("labels each mix with the highest level it reaches", () => {
    const m = gradeMixes(base, 3, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS);
    expect(m[0].level).toBe("Magna cum laude"); // 3.57, under the Summa line
    expect(m.at(-1)!.level).toBe("Cum laude"); // 3.39 with three B-
  });

  it("returns nothing for impossible inputs", () => {
    expect(gradeMixes(base, 0, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS)).toEqual([]);
    expect(gradeMixes(base, 99, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS)).toEqual([]);
    expect(gradeMixes(base, 3, 4, ["Z"], DEFAULT_SCALE_ROWS, DEFAULT_HONORS)).toEqual([]);
  });
});

describe("groupByLevel", () => {
  it("groups highest level first and skips levels nothing reaches", () => {
    const base = { credits: 90, qualityPoints: 90 * 3.8 };
    const m = gradeMixes(base, 3, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS);
    const bands = groupByLevel(m, DEFAULT_HONORS);
    expect(bands[0].level).toBe("Summa cum laude");
    expect(bands[0].best.letters).toEqual(["A", "A", "A"]);
    expect(bands[0].lowest.gpa).toBeGreaterThanOrEqual(3.75);
    expect(bands.map((b) => b.level)).toEqual(["Summa cum laude", "Magna cum laude"]);
    expect(bands.reduce((n, b) => n + b.mixes.length, 0)).toBe(m.length);
  });
});

describe("sensitivityTable", () => {
  const base = { credits: 80, qualityPoints: 280 };
  it("runs from all top letters down to none, one cell per other letter", () => {
    const t = sensitivityTable(base, 3, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS);
    expect(t.map((r) => r.tops)).toEqual([3, 2, 1, 0]);
    expect(t[0].cells.map((c) => c.rest)).toEqual(["A-", "B+", "B", "B-"]);
    // all A: same as the best mix
    expect(t[0].cells[0].gpa).toBe(Math.round(((280 + 4 * 12) / 92) * 100) / 100);
    // no A's, all B-: same as the worst mix
    expect(t[3].cells[3].gpa).toBe(Math.round(((280 + 12 * 2.67) / 92) * 100) / 100);
    expect(t[0].cells[0].level).toBe("Magna cum laude");
  });
  it("gets worse down the rows and across the columns", () => {
    const t = sensitivityTable(base, 4, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS);
    for (let r = 1; r < t.length; r++)
      t[r].cells.forEach((c, i) => expect(c.gpa).toBeLessThanOrEqual(t[r - 1].cells[i].gpa));
    t.forEach((row) => row.cells.forEach((c, i) => i && expect(c.gpa).toBeLessThanOrEqual(row.cells[i - 1].gpa)));
  });
  it("returns nothing for impossible inputs", () => {
    expect(sensitivityTable(base, 0, 4, LETTERS, DEFAULT_SCALE_ROWS, DEFAULT_HONORS)).toEqual([]);
    expect(sensitivityTable(base, 3, 4, ["A"], DEFAULT_SCALE_ROWS, DEFAULT_HONORS)).toEqual([]);
  });
});
