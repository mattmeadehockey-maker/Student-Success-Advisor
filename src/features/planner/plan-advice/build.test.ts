import { describe, expect, it } from "vitest";
import { addDays, ymdInTz } from "@/shared/lib/dates";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import {
  at,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "@/shared/stats/test-fixtures";
import { buildPlan } from "./build";
import { daysBetween, rankCandidates, scored, urgencyOf } from "./rank";
import { upcomingWork } from "./recipes";
import type { PlanInputs } from "./signals";
import type { Candidate } from "./types";

const day = (week: number, dow: number) => ymdInTz(at(week, dow), FIXTURE_TIME_ZONE);

function inputs(courses: PlanInputs["courses"], extra: Partial<PlanInputs> = {}): PlanInputs {
  const now = at(10, 3); // a Thursday
  return {
    now,
    today: ymdInTz(now, FIXTURE_TIME_ZONE),
    timeZone: FIXTURE_TIME_ZONE,
    courses,
    semesterStart: FIXTURE_START,
    scaleRows: [...DEFAULT_SCALE_ROWS],
    examDates: [],
    examKeyDates: [],
    journal: [],
    ...extra,
  };
}

/** Busy weeks (two exams each) score far lower than light weeks; another busy week is coming up. */
function busyWeekCourse() {
  const items: ItemSpec[] = [
    ...[95, 96, 94, 97, 95, 96].map((percent, i): ItemSpec => ({
      title: `Homework ${i + 1}`,
      category: "Homework",
      percent,
      week: 2 + i,
    })),
    { title: "Exam A", category: "Exams", percent: 70, week: 8 },
    { title: "Exam B", category: "Exams", percent: 68, week: 8 },
    { title: "Exam C", category: "Exams", percent: 72, week: 9 },
    { title: "Exam D", category: "Exams", percent: 70, week: 9 },
    { title: "Exam E", category: "Exams", percent: null, week: 11 },
    { title: "Exam F", category: "Exams", percent: null, week: 11 },
    { title: "Report", category: "Homework", percent: null, week: 11 },
  ];
  return course("c1", "ABC 100", "#111", {
    credits: 3,
    categories: [
      { name: "Homework", weight: 50 },
      { name: "Exams", weight: 50 },
    ],
    items,
  });
}

function cand(over: Partial<Candidate>): Candidate {
  return {
    key: "start-early:c1:2026-11-02",
    type: "start-early",
    timeFrame: "week",
    courseId: "c1",
    code: "ABC",
    targetDate: "2026-11-02",
    itemId: null,
    group: null,
    text: "Do the thing.",
    why: "Because.",
    focus: "do the thing",
    payoff: { points: 2, label: "2 pts" },
    evidence: [],
    confidence: "high",
    sample: 20,
    source: "this-semester",
    link: { href: "/statistics", label: "stat" },
    task: null,
    score: { payoff: 0, urgency: 0, confidence: 0, total: 0 },
    ...over,
  };
}

describe("daysBetween and urgencyOf", () => {
  it("counts whole days", () => {
    expect(daysBetween("2026-11-02", "2026-11-05")).toBe(3);
    expect(daysBetween("2026-11-05", "2026-11-02")).toBe(-3);
  });
  it("falls as the date gets further away and never rises above 1", () => {
    expect(urgencyOf("week", "2026-11-02", "2026-11-02")).toBe(1);
    expect(urgencyOf("week", "2026-11-02", "2026-10-30")).toBe(1); // already past: due now
    expect(urgencyOf("week", "2026-11-02", "2026-11-08")).toBeCloseTo(1 / 3);
    expect(urgencyOf("month", "2026-11-02", "2026-11-16")).toBeCloseTo(0.5);
    expect(urgencyOf("semester", "2026-11-02", "2026-12-20")).toBe(1);
    expect(urgencyOf("week", "2026-11-02", null)).toBe(1);
  });
});

describe("rankCandidates", () => {
  const opts = { today: "2026-11-02", skipKeys: new Set<string>() };

  it("scores payoff x urgency x confidence and sorts best first", () => {
    const a = cand({ key: "a", payoff: { points: 4, label: "" }, confidence: "low" }); // 4 x 1 x 0.5 = 2
    const b = cand({ key: "b", payoff: { points: 3, label: "" }, confidence: "high" }); // 3
    const c = cand({ key: "c", payoff: { points: 9, label: "" }, targetDate: "2026-11-08" }); // 9 x 1/3 = 3.0 (tie with b)
    expect(scored(a, opts.today).score.total).toBeCloseTo(2);
    const out = rankCandidates([a, b, c], "week", opts);
    expect(out.map((x) => x.key)).toEqual(["b", "c", "a"]); // tie broken by key
  });

  it("keeps only the cap for each time frame (5 week, 3 month, 3 semester)", () => {
    const many = (frame: Candidate["timeFrame"]) =>
      Array.from({ length: 8 }, (_, n) =>
        cand({ key: `${frame}${n}`, timeFrame: frame, payoff: { points: n + 1, label: "" } }),
      );
    expect(rankCandidates(many("week"), "week", opts)).toHaveLength(5);
    expect(rankCandidates(many("month"), "month", opts)).toHaveLength(3);
    expect(rankCandidates(many("semester"), "semester", opts)).toHaveLength(3);
  });

  it("ignores candidates of other frames", () => {
    expect(rankCandidates([cand({ timeFrame: "month" })], "week", opts)).toEqual([]);
  });

  it("drops advice marked 'Not useful' and anything already used by a shorter frame", () => {
    const list = [cand({ key: "a" }), cand({ key: "b", itemId: "i1" }), cand({ key: "c" })];
    const out = rankCandidates(list, "week", {
      ...opts,
      skipKeys: new Set(["a"]),
      takenItems: new Set(["i1"]),
      takenKeys: new Set(["c"]),
    });
    expect(out).toEqual([]);
  });

  it("keeps one recommendation per assignment and one per group, and never repeats a key", () => {
    const list = [
      cand({ key: "a", itemId: "i1", payoff: { points: 5, label: "" } }),
      cand({ key: "b", itemId: "i1", payoff: { points: 4, label: "" } }),
      cand({ key: "h1", group: "habit", payoff: { points: 3, label: "" } }),
      cand({ key: "h2", group: "habit", payoff: { points: 2, label: "" } }),
      cand({ key: "a", itemId: "i2", payoff: { points: 1, label: "" } }),
    ];
    expect(rankCandidates(list, "week", opts).map((x) => x.key)).toEqual(["a", "h1"]);
  });

  it("is the same every time for the same input", () => {
    const list = [cand({ key: "x" }), cand({ key: "y" }), cand({ key: "z" })];
    expect(rankCandidates(list, "week", opts)).toEqual(rankCandidates([...list].reverse(), "week", opts));
  });
});

describe("upcomingWork", () => {
  it("lists ungraded work due today or later, soonest first, with its share of the final grade", () => {
    const list = upcomingWork(inputs([busyWeekCourse()]));
    expect(list.map((u) => u.item.title).sort()).toEqual(["Exam E", "Exam F", "Report"]);
    expect(list.every((u) => u.day >= inputs([]).today && u.share > 0)).toBe(true);
  });
  it("leaves out work that is already handed in, graded or excused", () => {
    const c = course("x", "X 1", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [
        { title: "Done", category: "Homework", percent: null, week: 11, status: "submitted" },
        { title: "Skip", category: "Homework", percent: null, week: 11, status: "excused" },
        { title: "Open", category: "Homework", percent: null, week: 11 },
      ],
    });
    expect(upcomingWork(inputs([c])).map((u) => u.item.title)).toEqual(["Open"]);
  });
});

describe("buildPlan", () => {
  it("says nothing without courses", () => {
    const plan = buildPlan(inputs([]));
    expect(plan.week).toEqual([]);
    expect(plan.month).toEqual([]);
    expect(plan.semester).toEqual([]);
    expect(plan.examPrep).toEqual([]);
    expect(plan.classTargets).toEqual([]);
    expect(plan.focus).toBeNull();
  });

  it("says nothing when the student has no history and nothing is on the calendar", () => {
    const empty = course("e", "E 1", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [{ title: "Homework 1", category: "Homework", percent: null, week: 12 }],
    });
    const plan = buildPlan(inputs([empty]));
    expect(plan.week).toEqual([]);
    expect(plan.semester).toEqual([]);
  });

  it("tells a student whose busy weeks cost points to start early, and shows the number behind it", () => {
    const i = inputs([busyWeekCourse()]);
    const plan = buildPlan(i);
    const early = plan.week.filter((c) => c.type === "start-early");
    expect(early.length).toBeGreaterThan(0);
    const c = early[0];
    expect(c.courseId).toBe("c1");
    expect(c.targetDate! >= i.today).toBe(true);
    expect(c.targetDate! <= day(11, 3)).toBe(true);
    expect(c.payoff.points).toBeGreaterThan(0);
    expect(c.confidence).not.toBe("high"); // 10 scores behind it
    expect(c.source).toBe("this-semester");
    expect(c.link.href).toBe("/insights/statistics?tab=habits#busy-weeks");
    expect(c.evidence.map((e) => e.signal)).toContain("busy-weeks");
    expect(c.task).toMatchObject({ courseId: "c1", date: c.targetDate });
    expect(c.key).toBe(`start-early:c1:${c.targetDate}`);
    expect(plan.focus).toMatch(/^This week, /);
  });

  it("never puts a number in a card that isn't in its evidence", () => {
    const sets = [inputs([busyWeekCourse()]), inputs(buildSemester())];
    for (const i of sets) {
      const names = i.courses.flatMap((c) => [c.code, ...c.items.map((x) => x.title)]);
      const plan = buildPlan(i);
      const cards = [...plan.week, ...plan.month, ...plan.semester];
      expect(cards.length).toBeGreaterThan(0);
      for (const c of cards) {
        let why = `${c.text} ${c.why}`;
        for (const n of names) why = why.split(n).join("");
        why = why.replace(
          /(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), )?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+/g,
          "",
        );
        const nums = why.match(/\d+(?:\.\d+)?/g) ?? [];
        const allowed = new Set(c.evidence.map((e) => String(e.value)));
        for (const n of nums) expect(allowed, `${c.key}: "${c.why}"`).toContain(n);
      }
    }
  });

  it("returns the same plan for the same data, and skips advice marked not useful", () => {
    const i = inputs([busyWeekCourse()]);
    const a = buildPlan(i);
    expect(buildPlan(i).week).toEqual(a.week);
    const skipped = buildPlan(i, new Set([a.week[0].key]));
    expect(skipped.week.map((c) => c.key)).not.toContain(a.week[0].key);
  });

  it("keeps a recommendation's key from one day to the next, even after its start date has passed", () => {
    const course = busyWeekCourse();
    const keysOn = (now: Date) => {
      const plan = buildPlan(inputs([course], { now, today: ymdInTz(now, FIXTURE_TIME_ZONE) }));
      return plan.week.filter((c) => c.type === "start-early").map((c) => c.key);
    };
    // The report is due Thursday of week 11; the ideal start (Monday) has passed on Tuesday and Wednesday.
    const tue = keysOn(at(11, 1));
    const wed = keysOn(at(11, 2));
    expect(tue.length).toBeGreaterThan(0);
    expect(wed).toEqual(tue);
    expect(buildPlan(inputs([course], { now: at(11, 2), today: day(11, 2) })).week[0].targetDate).toBe(day(11, 2));
  });

  it("uses the right article for a letter grade", () => {
    const plan = buildPlan(inputs(buildSemester()));
    const text = [...plan.week, ...plan.month, ...plan.semester].flatMap((c) => [c.text, c.why, c.payoff.label]);
    text.push(...plan.classTargets.map((t) => t.reason));
    for (const t of text) expect(t).not.toMatch(/[aA] [AF][+-]?/);
  });

  it("keeps at most one candidate per assignment across week and month", () => {
    const plan = buildPlan(inputs([busyWeekCourse()]));
    const ids = [...plan.week, ...plan.month].flatMap((c) => (c.itemId ? [c.itemId] : []));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("suggests submitting a day early only when early work has scored higher", () => {
    const mk = (early: number, late: number) =>
      course("t", "T 1", "#000", {
        credits: 3,
        categories: [{ name: "Homework", weight: 100 }],
        items: [
          ...[early, early, early].map((percent, i): ItemSpec => ({
            title: `E${i}`,
            category: "Homework",
            percent,
            week: 2 + i,
            daysEarly: 2,
          })),
          ...[late, late, late].map((percent, i): ItemSpec => ({
            title: `L${i}`,
            category: "Homework",
            percent,
            week: 5 + i,
            daysEarly: 0.01,
          })),
          { title: "Lab 9", category: "Homework", percent: null, week: 10 },
        ],
      });
    const better = buildPlan(inputs([mk(96, 80)])).week.filter((c) => c.type === "submit-early");
    expect(better).toHaveLength(1);
    expect(better[0].itemId).toBe("t-a6");
    expect(better[0].targetDate).toBe(day(10, 3)); // the day before is already past, so today
    expect(better[0].evidence[0].value).toBe(16);
    expect(buildPlan(inputs([mk(80, 96)])).week.filter((c) => c.type === "submit-early")).toEqual([]);
    expect(buildPlan(inputs([mk(90, 89)])).week.filter((c) => c.type === "submit-early")).toEqual([]);
  });

  it("warns about an event on the check-in and links it to work due around it", () => {
    const entry: JournalEntryView = {
      id: "j1",
      number: 1,
      at: at(10, 3).getTime(),
      day: day(10, 6),
      endDay: null,
      note: "",
      tag: "Travel",
      impact: null,
      courseIds: [],
    };
    const c = course("t", "T 1", "#000", {
      credits: 3,
      categories: [{ name: "Homework", weight: 100 }],
      items: [{ title: "Lab 9", category: "Homework", percent: null, week: 11 }],
    });
    const plan = buildPlan(inputs([c], { journal: [entry] }));
    const card = plan.week.find((x) => x.type === "event-ahead")!;
    expect(card).toBeDefined();
    expect(card.text).toContain("travel");
    expect(card.targetDate).toBe(day(10, 5)); // the day before
    expect(card.confidence).toBe("low");
    expect(card.source).toBe("calendar");
  });

  it("ignores an event that has already passed", () => {
    const entry: JournalEntryView = {
      id: "j1",
      number: 1,
      at: 0,
      day: day(9, 1),
      endDay: null,
      note: "",
      tag: "Travel",
      impact: null,
      courseIds: [],
    };
    const plan = buildPlan(inputs([busyWeekCourse()], { journal: [entry] }));
    expect(plan.week.filter((x) => x.type === "event-ahead")).toEqual([]);
  });

  it("gives every class a stance: push, protect, accept or none", () => {
    const plan = buildPlan(inputs(buildSemester(), { now: at(10, 3) }));
    expect(plan.classTargets.map((t) => t.code)).toEqual(buildSemester().map((c) => c.code));
    for (const t of plan.classTargets) {
      expect(["push", "protect", "accept", "none"]).toContain(t.stance);
      expect(t.reason.length).toBeGreaterThan(0);
    }
    expect(plan.classTargets.find((t) => t.code === "NEW 101")!.stance).toBe("none");
  });

  it("lists exam prep dates earlier when the student's exams run below their homework", () => {
    const c = course("m", "MKT 201", "#000", {
      credits: 3,
      categories: [
        { name: "Homework", weight: 50 },
        { name: "Exams", weight: 50 },
      ],
      items: [
        ...[100, 98, 99].map((percent, i): ItemSpec => ({
          title: `Homework ${i}`,
          category: "Homework",
          percent,
          week: 2 + i,
        })),
        ...[70, 72, 74].map((percent, i): ItemSpec => ({
          title: `Exam ${i + 1}`,
          category: "Exams",
          percent,
          week: 3 + i * 2,
        })),
        { title: "Exam 4", category: "Exams", percent: null, week: 13 },
      ],
    });
    const i = inputs([c]);
    const plan = buildPlan(i);
    const prep = plan.examPrep.find((p) => p.exam === "Exam 4")!;
    expect(prep.examDate).toBe(day(13, 3));
    expect(prep.leadDays).toBe(10); // 7 + 3 for exams running below homework
    expect(prep.prepStart).toBe(addDays(day(13, 3), -10));
    expect(prep.reasons[0]).toMatch(/exams run \d+ pts below your homework/);
    const card = plan.month.find((x) => x.type === "exam-prep")!;
    expect(card.targetDate).toBe(prep.prepStart);
    expect(card.evidence.map((e) => e.signal)).toContain("exams-vs-homework");
  });

  it("turns a close exam into a month recommendation with a task", () => {
    const c = course("m", "MKT 201", "#000", {
      credits: 3,
      categories: [{ name: "Exams", weight: 100 }],
      items: [{ title: "Midterm Exam", category: "Exams", percent: null, week: 12 }],
    });
    const plan = buildPlan(inputs([c]));
    const card = plan.month.find((x) => x.type === "exam-prep")!;
    expect(card).toBeDefined();
    expect(card.confidence).toBe("high"); // a calendar fact
    expect(card.sample).toBe(0);
    expect(card.targetDate).toBe(day(11, 3)); // 7 days before the Thursday of week 12 = today
    expect(card.task?.minutes).toBe(90);
    expect(plan.examPrep[0].leadDays).toBe(7);
  });

  it("chooses one habit to change for the semester", () => {
    const plan = buildPlan(inputs([busyWeekCourse()]));
    expect(plan.semester.filter((c) => c.type === "habit").length).toBeLessThanOrEqual(1);
  });
});
