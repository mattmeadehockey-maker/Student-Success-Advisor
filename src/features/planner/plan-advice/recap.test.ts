import { describe, expect, it } from "vitest";
import { ymdInTz } from "@/shared/lib/dates";
import { at, course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "@/shared/stats/test-fixtures";
import { recapLines, scorecard, weekRecap } from "./recap";

const today = ymdInTz(at(10, 3), FIXTURE_TIME_ZONE); // a Thursday; last week is week 9
const opts = (followedAt: Date[] = []) => ({
  today,
  timeZone: FIXTURE_TIME_ZONE,
  semesterStart: FIXTURE_START,
  followedAt,
});
const CATEGORIES = [{ name: "Homework", weight: 100 }];
const make = (items: ItemSpec[]) => [course("c1", "ABC 100", "#111", { credits: 3, categories: CATEGORIES, items })];

describe("weekRecap", () => {
  it("covers last Monday to Sunday and counts what was due, graded, missing and late", () => {
    const r = weekRecap(
      make([
        { title: "A", category: "Homework", percent: 80, week: 9 },
        { title: "B", category: "Homework", percent: 100, week: 9 },
        { title: "C", category: "Homework", percent: 0, week: 9, status: "missing" },
        { title: "D", category: "Homework", percent: 90, week: 9, daysEarly: -2 }, // handed in late
        { title: "Old", category: "Homework", percent: 50, week: 8 },
        { title: "This week", category: "Homework", percent: null, week: 10 },
        { title: "Bonus", category: "Homework", percent: 100, week: 9, extraCredit: true },
        { title: "Excused", category: "Homework", percent: null, week: 9, status: "excused" },
      ]),
      opts([at(9, 1), at(9, 5), at(10, 1), at(8, 6)]), // two last week, one this week, one the week before
    );
    expect(r.from).toBe("2026-10-26");
    expect(r.to).toBe("2026-11-01");
    expect(r.label).toBe("Oct 26 to Nov 1");
    expect(r.due).toBe(4);
    expect(r.missing).toBe(1);
    expect(r.late).toBe(1);
    expect(r.graded).toBe(4); // a missing assignment scores 0
    expect(r.average).toBeCloseTo((80 + 100 + 0 + 90) / 4);
    expect(r.followed).toBe(2);
  });

  it("has no average when nothing was due", () => {
    const r = weekRecap(make([{ title: "Later", category: "Homework", percent: null, week: 12 }]), opts());
    expect(r.due).toBe(0);
    expect(r.graded).toBe(0);
    expect(r.average).toBeNull();
  });
});

describe("recapLines", () => {
  it("says what happened in plain sentences", () => {
    const lines = recapLines({
      from: "2026-10-26",
      to: "2026-11-01",
      label: "Oct 26 to Nov 1",
      due: 4,
      graded: 3,
      average: 90.4,
      missing: 1,
      late: 2,
      followed: 1,
    });
    expect(lines).toEqual([
      "4 items were due last week.",
      "3 scores so far, averaging 90%.",
      "1 is marked missing.",
      "2 were handed in late.",
      "You marked 1 recommendation done.",
    ]);
  });

  it("handles an empty week and work with no scores yet", () => {
    const base = { from: "", to: "", label: "", due: 0, graded: 0, average: null, missing: 0, late: 0, followed: 0 };
    expect(recapLines(base)).toEqual(["Nothing was due last week."]);
    expect(recapLines({ ...base, due: 1 })).toEqual(["1 item was due last week.", "None of it has a score yet."]);
  });
});

describe("scorecard", () => {
  const done = (taskId: string | null = null, taskDone: boolean | null = null) => ({
    status: "done" as const,
    taskId,
    taskDone,
  });
  const notUseful = { status: "not-useful" as const, taskId: null, taskDone: null };

  it("stays hidden until 10 recommendations were followed", () => {
    expect(scorecard(Array.from({ length: 9 }, () => done()))).toBeNull();
    expect(
      scorecard([...Array.from({ length: 9 }, () => done()), ...Array.from({ length: 20 }, () => notUseful)]),
    ).toBeNull();
  });

  it("counts followed, tasks and not-useful marks", () => {
    const marks = [
      ...Array.from({ length: 6 }, () => done()),
      done("t1", true),
      done("t2", true),
      done("t3", false),
      done("t4", null),
      notUseful,
      notUseful,
    ];
    const card = scorecard(marks)!;
    expect(card.followed).toBe(10);
    expect(card.tasksAdded).toBe(4);
    expect(card.tasksFinished).toBe(2);
    expect(card.notUseful).toBe(2);
    expect(card.followedShare).toBeCloseTo((10 / 12) * 100);
  });
});
