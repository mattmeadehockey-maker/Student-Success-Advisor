import { describe, expect, it } from "vitest";
import { ymdInTz } from "@/shared/lib/dates";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import { at, course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "@/shared/stats/test-fixtures";
import {
  nextRefreshAt,
  needsRegeneration,
  REFRESH_MIN_MS,
  stateKey,
  triggerStateOf,
  type TriggerState,
} from "./refresh";
import type { PlanInputs } from "./signals";

function inputs(items: ItemSpec[], extra: Partial<PlanInputs> = {}): PlanInputs {
  const now = at(10, 3);
  return {
    now,
    today: ymdInTz(now, FIXTURE_TIME_ZONE),
    timeZone: FIXTURE_TIME_ZONE,
    courses: [
      course("c", "C 1", "#000", {
        credits: 3,
        categories: [{ name: "Homework", weight: 100 }],
        items,
      }),
    ],
    semesterStart: FIXTURE_START,
    scaleRows: [...DEFAULT_SCALE_ROWS],
    examDates: [],
    examKeyDates: [],
    journal: [],
    ...extra,
  };
}

// Twenty equal items, so one item is worth 5% of the final grade; the smaller ones below are worth 2.5%.
const hw = (n: number, percent: number | null): ItemSpec[] =>
  Array.from({ length: n }, (_, i) => ({ title: `HW ${i}`, category: "Homework", percent, week: 2 + (i % 8) }));
const base = (): ItemSpec[] => [...hw(19, 90), { title: "Last", category: "Homework", percent: null, week: 11 }];

describe("needsRegeneration", () => {
  const saved = triggerStateOf(inputs(base()));

  it("is true with nothing saved", () => expect(needsRegeneration(null, saved)).toBe(true));
  it("is false when nothing changed", () =>
    expect(needsRegeneration(saved, triggerStateOf(inputs(base())))).toBe(false));

  it("is true on the first visit of a new week", () => {
    const later = triggerStateOf(inputs(base(), { now: at(11, 1), today: ymdInTz(at(11, 1), FIXTURE_TIME_ZONE) }));
    expect(later.week).not.toBe(saved.week);
    expect(needsRegeneration(saved, later)).toBe(true);
    // Another day in the same week does nothing.
    const sameWeek = triggerStateOf(inputs(base(), { now: at(10, 5), today: ymdInTz(at(10, 5), FIXTURE_TIME_ZONE) }));
    expect(needsRegeneration(saved, sameWeek)).toBe(false);
  });

  it("is true when a grade moves by 1 point or more, false for less", () => {
    const items = base();
    items[0] = { ...items[0], percent: 91 }; // +1 point of 100
    expect(needsRegeneration(saved, triggerStateOf(inputs(items)))).toBe(true);
    items[0] = { ...items[0], percent: 90.5 };
    expect(needsRegeneration(saved, triggerStateOf(inputs(items)))).toBe(false);
  });

  it("is true when a grade worth 5% of the final is added, false for a smaller one", () => {
    const big = base();
    big[19] = { ...big[19], percent: 88 }; // 1 of 20 equal items = 5%
    expect(needsRegeneration(saved, triggerStateOf(inputs(big)))).toBe(true);

    const forty = (graded: boolean): ItemSpec[] => [
      ...hw(39, 90),
      { title: "Last", category: "Homework", percent: graded ? 88 : null, week: 11 },
    ]; // each item is 2.5%
    expect(needsRegeneration(triggerStateOf(inputs(forty(false))), triggerStateOf(inputs(forty(true))))).toBe(false);
  });

  it("is true when a check-in is added or its date changes", () => {
    const entry = (day: string): JournalEntryView => ({
      id: "j1",
      number: 1,
      at: 0,
      day,
      endDay: null,
      note: "",
      tag: "Travel",
      impact: null,
      courseIds: [],
    });
    const withEntry = triggerStateOf(inputs(base(), { journal: [entry("2026-12-10")] }));
    expect(needsRegeneration(saved, withEntry)).toBe(true);
    expect(needsRegeneration(withEntry, triggerStateOf(inputs(base(), { journal: [entry("2026-12-10")] })))).toBe(
      false,
    );
    expect(needsRegeneration(withEntry, triggerStateOf(inputs(base(), { journal: [entry("2026-12-11")] })))).toBe(true);
  });

  it("is true when exam dates or category weights change (a syllabus was approved)", () => {
    const withExam = triggerStateOf(
      inputs(base(), { examKeyDates: [{ courseId: "c", title: "Final", date: "2026-12-16" }] }),
    );
    expect(needsRegeneration(saved, withExam)).toBe(true);
    const moved = triggerStateOf(
      inputs(base(), { examKeyDates: [{ courseId: "c", title: "Final", date: "2026-12-17" }] }),
    );
    expect(needsRegeneration(withExam, moved)).toBe(true);
  });

  it("is true when a course is renamed, and once for a plan saved before display names existed", () => {
    const renamed = inputs(base());
    renamed.courses = renamed.courses.map((c) => ({ ...c, code: "Security Valuation" }));
    expect(needsRegeneration(saved, triggerStateOf(renamed))).toBe(true);
    const { names: _names, ...oldSave } = saved;
    void _names;
    expect(needsRegeneration(oldSave, triggerStateOf(inputs(base())))).toBe(true);
  });

  it("is true when a big grade was cleared", () => {
    const cleared = base();
    cleared[0] = { ...cleared[0], percent: null };
    expect(needsRegeneration(saved, triggerStateOf(inputs(cleared)))).toBe(true);
  });

  it("gives equal keys for equal states and different keys otherwise", () => {
    expect(stateKey(saved)).toBe(stateKey(triggerStateOf(inputs(base()))));
    const items = base();
    items[0] = { ...items[0], percent: 70 };
    expect(stateKey(saved)).not.toBe(stateKey(triggerStateOf(inputs(items))));
  });

  it("survives a trip through JSON, as it does in the database", () => {
    const round = JSON.parse(JSON.stringify(saved)) as TriggerState;
    expect(needsRegeneration(round, saved)).toBe(false);
  });
});

describe("nextRefreshAt", () => {
  const now = new Date("2026-12-04T15:00:00Z");
  it("allows the first refresh at once", () => expect(nextRefreshAt(null, now)).toBeNull());
  it("blocks for an hour after the last build", () => {
    const last = new Date(now.getTime() - 10 * 60_000);
    expect(nextRefreshAt(last, now)).toEqual(new Date(last.getTime() + REFRESH_MIN_MS));
  });
  it("allows it again after an hour", () => {
    expect(nextRefreshAt(new Date(now.getTime() - REFRESH_MIN_MS), now)).toBeNull();
  });
});
