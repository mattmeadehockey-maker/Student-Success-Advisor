/**
 * Early-semester mode. A class with fewer than 5 graded items, or any class before week 3, has too little of this
 * semester's data to find patterns in. For those classes the plan leans on three other sources instead:
 *   - last semester's patterns ("Based on last semester"), through the same recipes with last semester's numbers,
 *   - this semester's syllabus details compared across classes ("From your syllabus"),
 *   - the calendar (already part of the recipes).
 * Cards built this way are marked `early` and shown as "Limited data". With no earlier semester there is just the
 * syllabus and the calendar. Pure and tested.
 */

import { addDays } from "@/shared/lib/dates";
import { confidenceFor } from "@/shared/stats/confidence";
import { submissionTiming } from "@/features/insights/lib/canvas-data";
import { crunchPenalty } from "@/features/insights/lib/drivers";
import type { StatsCourse } from "@/shared/stats/types";
import { ev, make, monthRecipes, stat, weekRecipes } from "./recipes";
import type { PlanInputs, Signals } from "./signals";
import type { Candidate, RecipeType } from "./types";
import { PLAN_EARLY_MIN_GRADED, PLAN_EARLY_WEEKS, PLAN_FLAT_PAYOFF, PLAN_SYLLABUS_GAP } from "@/shared/config";

export interface EarlyState {
  /** At least one class is in early-semester mode. */
  active: boolean;
  /** Today is before week 3 of the semester. */
  beforeWeek3: boolean;
  /** The classes in early-semester mode. */
  courseIds: Set<string>;
  codes: string[];
  /** Plan-wide advice (no single class) is early too: before week 3, or fewer than 5 graded items in all. */
  overall: boolean;
  /** The name of the semester the borrowed patterns come from, or null. */
  previousName: string | null;
}

const gradedCount = (c: StatsCourse) => c.items.filter((x) => x.status === "graded").length;

export function earlyState(i: PlanInputs): EarlyState {
  const beforeWeek3 = i.semesterStart !== null && i.today < addDays(i.semesterStart, 7 * (PLAN_EARLY_WEEKS - 1));
  const early = i.courses.filter((c) => beforeWeek3 || gradedCount(c) < PLAN_EARLY_MIN_GRADED);
  const total = i.courses.reduce((n, c) => n + gradedCount(c), 0);
  return {
    active: early.length > 0,
    beforeWeek3,
    courseIds: new Set(early.map((c) => c.id)),
    codes: early.map((c) => c.code),
    overall: beforeWeek3 || total < PLAN_EARLY_MIN_GRADED,
    previousName: i.previous ? i.previous.name : null,
  };
}

/** Patterns that need many scores from this semester; early on they are replaced by last semester's. */
const PATTERN_TYPES: readonly RecipeType[] = [
  "start-early",
  "submit-early",
  "class-spillover",
  "event-ahead",
  "recurring-event",
  "front-load",
  "habit",
];
/** The recipes whose evidence last semester's numbers can stand in for. */
const BORROWABLE: readonly RecipeType[] = ["start-early", "submit-early", "front-load"];

const r0 = (n: number) => Math.round(n);

/** Last semester's busy-week effect and submission timing, when it has enough scores to trust. */
function lastSemester(i: PlanInputs) {
  if (!i.previous) return null;
  const ctx = { timeZone: i.timeZone, semesterStart: i.previous.semesterStart };
  const crunch = crunchPenalty(i.previous.courses, [], ctx);
  const timing = submissionTiming(i.previous.courses, ctx);
  return {
    crunch,
    timing,
    crunchOk: confidenceFor(crunch.sample) !== "hidden",
    timingOk: confidenceFor(timing.sample) !== "hidden",
  };
}

type Lists = { week: Candidate[]; month: Candidate[]; semester: Candidate[] };

/** Swaps thin this-semester patterns for last semester's and adds the syllabus comparison. Not early: unchanged. */
export function applyEarlyMode(i: PlanInputs, s: Signals, lists: Lists): { lists: Lists; state: EarlyState } {
  const state = earlyState(i);
  if (!state.active) return { lists, state };
  const isEarly = (c: Candidate) => (c.courseId ? state.courseIds.has(c.courseId) : state.overall);

  const prev = lastSemester(i);
  const borrowed: Candidate[] = [];
  if (prev && (prev.crunchOk || prev.timingOk)) {
    const stand = { ...s, crunch: prev.crunch, timing: prev.timing };
    for (const c of [...weekRecipes(i, stand), ...monthRecipes(i, stand)]) {
      if (!BORROWABLE.includes(c.type) || c.sample === 0 || !isEarly(c)) continue;
      if (c.type === "submit-early" ? !prev.timingOk : !prev.crunchOk) continue;
      borrowed.push({ ...c, source: "last-semester", confidence: "low", early: true });
    }
  }
  const borrowedKeys = new Set(borrowed.map((c) => c.key));
  const keep = (cards: Candidate[], frame: Candidate["timeFrame"]) => [
    ...cards.filter(
      (c) =>
        !borrowedKeys.has(c.key) && !(PATTERN_TYPES.includes(c.type) && c.source === "this-semester" && isEarly(c)),
    ),
    ...borrowed.filter((c) => c.timeFrame === frame),
  ];

  return {
    lists: {
      week: keep(lists.week, "week"),
      month: keep(lists.month, "month"),
      semester: [...keep(lists.semester, "semester"), ...syllabusRecipes(i, state)],
    },
    state,
  };
}

/**
 * Syllabus comparison: the class that puts far more of its grade on one kind of work than the others do.
 * (The weights come from the syllabus the student approved, or from Canvas.)
 */
export function syllabusRecipes(i: PlanInputs, state: EarlyState): Candidate[] {
  const tops = i.courses
    .map((course) => {
      const top = course.weights.filter((w) => w.weight > 0).sort((a, b) => b.weight - a.weight)[0];
      return top ? { course, name: top.name, weight: top.weight } : null;
    })
    .filter((t) => t !== null);
  if (tops.length < 2) return [];

  const best = tops
    .filter((t) => state.courseIds.has(t.course.id))
    .map((t) => {
      const others = tops.filter((o) => o.course.id !== t.course.id).map((o) => o.weight);
      return { ...t, mostElsewhere: Math.max(...others), gap: t.weight - Math.max(...others) };
    })
    .filter((t) => t.gap >= PLAN_SYLLABUS_GAP)
    .sort((a, b) => b.gap - a.gap)[0];
  if (!best) return [];

  const { course, name, weight, mostElsewhere } = best;
  const card = make({
    type: "syllabus-weight",
    timeFrame: "semester",
    course,
    targetDate: i.semesterStart ?? i.today,
    text: `Give ${name} in ${course.code} extra time from the start. It's ${r0(weight)}% of that grade.`,
    why: `That's more than any single kind of work in your other courses, where the most is ${r0(mostElsewhere)}%.`,
    focus: `give ${name} in ${course.code} extra time`,
    payoffPoints: PLAN_FLAT_PAYOFF.noHistory,
    payoffLabel: `${r0(weight)}% of ${course.code} rides on ${name}`,
    evidence: [
      ev("syllabus", `${name} share of ${course.code}`, r0(weight), "%"),
      ev("syllabus", "Most any other course puts on one kind of work", r0(mostElsewhere), "%"),
    ],
    sample: 0,
    link: stat("targets", "next-letter", "Points needed for the next letter"),
    task: null,
  });
  return [{ ...card, source: "syllabus", confidence: "low", early: true }];
}

const list = (items: string[]) =>
  items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** The sentence shown under "Focus of the week" in early-semester mode; null when not early. */
export function earlyNote(state: EarlyState): string | null {
  if (!state.active) return null;
  const sources = state.previousName
    ? `last semester (${state.previousName}), your syllabi and your calendar`
    : "your syllabi and your calendar";
  const who = state.beforeWeek3
    ? "It's early in the semester"
    : `${list(state.codes)} ${state.codes.length === 1 ? "has" : "have"} fewer than ${PLAN_EARLY_MIN_GRADED} graded items`;
  return `${who}, so some advice comes from ${sources} instead of this semester's grades. Those cards say "Limited data".`;
}
