import { beforeEach, describe, expect, it } from "vitest";
import { clearStatsCache, fingerprintOf, MAX_SLOTS, memoStats, statsCacheInfo } from "./memo";

const input = (studentId: string, semesterId: string, data: unknown = { scores: [90, 80] }) => ({
  studentId,
  scope: "this",
  selected: { id: semesterId },
  data,
});

describe("memoStats", () => {
  beforeEach(() => clearStatsCache());

  it("works an analysis out once while the data is unchanged", () => {
    let runs = 0;
    const compute = () => ({ total: ++runs });
    // A new input object each time, as each request builds its own context, with the same data.
    expect(memoStats(input("a", "fall"), "x", compute)).toEqual({ total: 1 });
    expect(memoStats(input("a", "fall"), "x", compute)).toEqual({ total: 1 });
    expect(runs).toBe(1);
    expect(statsCacheInfo()).toMatchObject({ hits: 1, misses: 1, slots: 1 });
  });

  it("works it out again when any of the data changes, and keeps only the new result", () => {
    let runs = 0;
    const compute = () => ++runs;
    memoStats(input("a", "fall", { scores: [90, 80] }), "x", compute);
    expect(memoStats(input("a", "fall", { scores: [90, 81] }), "x", compute)).toBe(2);
    expect(statsCacheInfo().slots).toBe(1);
    // Changing back is a change too: the old result was replaced, not kept beside the new one.
    expect(memoStats(input("a", "fall", { scores: [90, 80] }), "x", compute)).toBe(3);
  });

  it("keeps students, semesters and analyses apart, even with identical data", () => {
    let runs = 0;
    const compute = () => ++runs;
    memoStats(input("a", "fall"), "x", compute);
    memoStats(input("b", "fall"), "x", compute);
    memoStats(input("a", "spring"), "x", compute);
    memoStats(input("a", "fall"), "y", compute);
    memoStats({ ...input("a", "fall"), scope: "all", selected: null }, "x", compute);
    expect(runs).toBe(5);
  });

  it("forgets one student's results without touching anyone else's", () => {
    memoStats(input("a", "fall"), "x", () => 1);
    memoStats(input("b", "fall"), "x", () => 1);
    clearStatsCache("a");
    let runs = 0;
    memoStats(input("a", "fall"), "x", () => ++runs);
    memoStats(input("b", "fall"), "x", () => ++runs);
    expect(runs).toBe(1);
  });

  it("holds at most MAX_SLOTS results, dropping the least recently used", () => {
    for (let i = 0; i <= MAX_SLOTS; i++) memoStats(input(`s${i}`, "fall"), "x", () => i);
    expect(statsCacheInfo().slots).toBe(MAX_SLOTS);
    let runs = 0;
    memoStats(input("s0", "fall"), "x", () => ++runs); // the oldest went
    memoStats(input(`s${MAX_SLOTS}`, "fall"), "x", () => ++runs); // the newest stayed
    expect(runs).toBe(1);
  });

  it("freezes a cached result outside production, so a page can't change what another page is shown", () => {
    const value = memoStats(input("a", "fall"), "x", () => ({ rows: [{ n: 1 }], at: new Date(0) }));
    expect(Object.isFrozen(value.rows[0])).toBe(true);
    expect(() => value.rows.push({ n: 2 })).toThrow();
    expect(value.at.getTime()).toBe(0);
  });
});

describe("fingerprintOf", () => {
  it("sees inside maps and sets, which JSON alone would print as {}", () => {
    expect(fingerprintOf({ m: new Map([["a", 1]]) })).not.toBe(fingerprintOf({ m: new Map([["a", 2]]) }));
    expect(fingerprintOf({ s: new Set([1]) })).not.toBe(fingerprintOf({ s: new Set([2]) }));
  });

  it("is the same for the same data", () => {
    expect(fingerprintOf({ a: [1, 2], d: new Date(5) })).toBe(fingerprintOf({ a: [1, 2], d: new Date(5) }));
  });
});
