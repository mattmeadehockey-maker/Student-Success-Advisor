import { describe, expect, it } from "vitest";
import { ymdInTz } from "@/shared/lib/dates";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { at, course, FIXTURE_START, FIXTURE_TIME_ZONE, type ItemSpec } from "@/shared/stats/test-fixtures";
import { buildPlan } from "./build";
import { applyEarlyMode, earlyNote, earlyState, syllabusRecipes } from "./early";
import { computeSignals, type PlanInputs } from "./signals";
import type { Candidate } from "./types";

function inputs(courses: PlanInputs["courses"], extra: Partial<PlanInputs> = {}, week = 10): PlanInputs {
  const now = at(week, 3);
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

const CATEGORIES = [
  { name: "Homework", weight: 50 },
  { name: "Exams", weight: 50 },
];

/** A full semester: busy weeks (two exams each) score far lower than light weeks. */
function lastSemesterCourse() {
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
  ];
  return course("old", "ABC 100", "#111", { credits: 3, categories: CATEGORIES, items });
}

/** This semester: only 3 graded items so far, and a busy week coming. */
function newCourse(id = "c1", categories = CATEGORIES) {
  const items: ItemSpec[] = [
    ...[95, 96, 94].map((percent, i): ItemSpec => ({
      title: `Homework ${i + 1}`,
      category: "Homework",
      percent,
      week: 2 + i,
    })),
    { title: "Exam E", category: "Exams", percent: null, week: 11 },
    { title: "Exam F", category: "Exams", percent: null, week: 11 },
    { title: "Report", category: "Homework", percent: null, week: 11 },
  ];
  return course(id, "ABC 100", "#111", { credits: 3, categories, items });
}

function cand(over: Partial<Candidate>): Candidate {
  return {
    key: "k",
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

const previous = (name = "Spring 2026") => ({ name, courses: [lastSemesterCourse()], semesterStart: FIXTURE_START });

describe("earlyState", () => {
  it("is early for a course with fewer than 5 graded items", () => {
    const state = earlyState(inputs([newCourse()]));
    expect(state.active).toBe(true);
    expect(state.courseIds.has("c1")).toBe(true);
    expect(state.beforeWeek3).toBe(false);
    expect(state.overall).toBe(true); // 3 graded in all
  });

  it("is not early with 5 or more graded items after week 3", () => {
    expect(earlyState(inputs([lastSemesterCourse()])).active).toBe(false);
  });

  it("is early for every course before week 3, however many items are graded", () => {
    const state = earlyState(inputs([lastSemesterCourse()], {}, 2));
    expect(state.beforeWeek3).toBe(true);
    expect(state.active).toBe(true);
    expect(state.overall).toBe(true);
  });

  it("names the previous semester when there is one", () => {
    expect(earlyState(inputs([newCourse()], { previous: previous() })).previousName).toBe("Spring 2026");
    expect(earlyState(inputs([newCourse()])).previousName).toBeNull();
  });
});

describe("applyEarlyMode", () => {
  it("leaves the lists alone when no course is early", () => {
    const i = inputs([lastSemesterCourse()]);
    const lists = { week: [cand({})], month: [], semester: [] };
    expect(applyEarlyMode(i, computeSignals(i), lists).lists).toBe(lists);
  });

  it("drops this-semester patterns for an early course and keeps facts from its grades and calendar", () => {
    const i = inputs([newCourse()]);
    const lists = {
      week: [
        cand({ key: "pattern" }),
        cand({ key: "calendar", type: "front-load", source: "calendar", sample: 0 }),
        cand({ key: "low-score", type: "after-low-score" }),
        cand({ key: "other-class", courseId: "c9" }),
      ],
      month: [],
      semester: [],
    };
    const keys = applyEarlyMode(i, computeSignals(i), lists).lists.week.map((c) => c.key);
    expect(keys).toEqual(["calendar", "low-score", "other-class"]);
  });

  it("brings in last semester's busy-week pattern, marked as limited data", () => {
    const plan = buildPlan(inputs([newCourse()], { previous: previous() }));
    const start = plan.week.find((c) => c.type === "start-early");
    expect(start).toBeDefined();
    expect(start!.source).toBe("last-semester");
    expect(start!.early).toBe(true);
    expect(start!.confidence).toBe("low");
    expect(start!.evidence.some((e) => e.signal === "busy-weeks" && e.value > 0)).toBe(true);
  });

  it("has no last-semester cards when there is no earlier semester", () => {
    const plan = buildPlan(inputs([newCourse()]));
    const all = [...plan.week, ...plan.month, ...plan.semester];
    expect(all.some((c) => c.source === "last-semester")).toBe(false);
    expect(all.some((c) => c.source === "this-semester" && ["start-early", "submit-early"].includes(c.type))).toBe(
      false,
    );
  });

  it("ignores an earlier semester that has too few scores to trust", () => {
    const thin = { name: "Spring 2026", courses: [newCourse("old")], semesterStart: FIXTURE_START };
    const plan = buildPlan(inputs([newCourse()], { previous: thin }));
    expect([...plan.week, ...plan.month].some((c) => c.source === "last-semester")).toBe(false);
  });
});

describe("syllabusRecipes", () => {
  const heavy = [
    { name: "Homework", weight: 40 },
    { name: "Exams", weight: 60 },
  ];
  const light = [
    { name: "Homework", weight: 45 },
    { name: "Exams", weight: 45 },
    { name: "Participation", weight: 10 },
  ];

  it("flags an early course that puts far more weight on one kind of work than the others do", () => {
    const i = inputs([
      newCourse("c1", heavy),
      course("c2", "XYZ 200", "#222", { credits: 3, categories: light, items: [] }),
    ]);
    const cards = syllabusRecipes(i, earlyState(i));
    expect(cards).toHaveLength(1);
    const card = cards[0];
    expect(card.type).toBe("syllabus-weight");
    expect(card.source).toBe("syllabus");
    expect(card.early).toBe(true);
    expect(card.courseId).toBe("c1");
    expect(card.evidence.map((e) => e.value)).toEqual([60, 45]);
  });

  it("says nothing when the courses look alike, or with one course", () => {
    const alike = inputs([
      newCourse("c1", light),
      course("c2", "XYZ 200", "#222", { credits: 3, categories: light, items: [] }),
    ]);
    expect(syllabusRecipes(alike, earlyState(alike))).toEqual([]);
    const one = inputs([newCourse("c1", heavy)]);
    expect(syllabusRecipes(one, earlyState(one))).toEqual([]);
  });
});

describe("earlyNote", () => {
  it("is null when no course is early", () => {
    expect(earlyNote(earlyState(inputs([lastSemesterCourse()])))).toBeNull();
  });

  it("names last semester and the courses with few grades", () => {
    const note = earlyNote(earlyState(inputs([newCourse()], { previous: previous() })))!;
    expect(note).toContain("ABC 100 has fewer than 5 graded items");
    expect(note).toContain("last semester (Spring 2026), your syllabi and your calendar");
  });

  it("leaves last semester out when there was none", () => {
    const note = earlyNote(earlyState(inputs([newCourse()], {}, 2)))!;
    expect(note).toContain("It's early in the semester");
    expect(note).not.toContain("last semester");
  });
});
