import { describe, expect, it } from "vitest";
import type { StoredEntry } from "@/lib/journal/journal";
import { entriesBetween, entriesByWeek, entriesForList, groupByDay, numberEntries, tagsIn } from "./journal-view";
import { at, FIXTURE_START, FIXTURE_TIME_ZONE } from "./test-fixtures";

const stored = (id: string, when: Date, tag: string, courseIds: string[] = []): StoredEntry => ({
  id,
  createdAt: when,
  note: `note ${id}`,
  tag,
  impact: null,
  courseIds,
});

const entries = numberEntries([
  stored("a", at(2, 1), "Busy week"),
  stored("b", at(2, 3), "Sick", ["econ"]),
  stored("c", at(5, 0), "Busy week"),
  stored("d", at(9, 2), "Travel"),
]);

describe("journal view", () => {
  it("numbers entries from 1, oldest first", () => {
    expect(entries.map((e) => [e.id, e.number])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
      ["d", 4],
    ]);
    expect(entries[1]).toMatchObject({ note: "note b", tag: "Sick", courseIds: ["econ"], at: at(2, 3).getTime() });
  });

  it("lists the tags in use, most used first", () => {
    expect(tagsIn(entries)).toEqual(["Busy week", "Sick", "Travel"]);
    expect(tagsIn([])).toEqual([]);
  });

  it("lists newest first, optionally for one tag, keeping each entry's number", () => {
    expect(entriesForList(entries, null).map((e) => e.number)).toEqual([4, 3, 2, 1]);
    expect(entriesForList(entries, "Busy week").map((e) => e.number)).toEqual([3, 1]);
    expect(entriesForList(entries, "Nothing")).toEqual([]);
  });

  it("picks the entries inside a time range", () => {
    expect(entriesBetween(entries, at(2, 2).getTime(), at(5, 0).getTime()).map((e) => e.number)).toEqual([2, 3]);
  });

  it("groups entries by week of the semester", () => {
    const byWeek = entriesByWeek(entries, { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START });
    expect([...byWeek.keys()]).toEqual([2, 5, 9]);
    expect(byWeek.get(2)!.map((e) => e.number)).toEqual([1, 2]);
    expect(entriesByWeek(entries, { timeZone: FIXTURE_TIME_ZONE, semesterStart: null }).size).toBe(0);
  });
});

describe("groupByDay", () => {
  it("puts entries from the same local day under one marker", () => {
    const groups = groupByDay(entries, FIXTURE_TIME_ZONE);
    expect(groups.map((g) => g.entries.map((e) => e.number))).toEqual([[1], [2], [3], [4]]);
    const same = numberEntries([
      stored("x", new Date("2026-09-10T14:00:00Z"), "Sick"),
      stored("y", new Date("2026-09-10T23:00:00Z"), "Sick"),
      stored("z", new Date("2026-09-11T02:00:00Z"), "Sick"), // still the 10th in New York (10 PM)
    ]);
    const g = groupByDay(same, FIXTURE_TIME_ZONE);
    expect(g).toHaveLength(1);
    expect(g[0].entries.map((e) => e.number)).toEqual([1, 2, 3]);
    expect(g[0].at).toBe(new Date("2026-09-10T14:00:00Z").getTime());
  });
});
