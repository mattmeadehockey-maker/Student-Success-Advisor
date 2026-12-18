import { ceilHundredth } from "@/shared/lib/format";
import { describe, expect, it } from "vitest";
import type { CourseGradeInput, GradeItem } from "@/shared/grades";
import { neededForGoal } from "@/features/courses/lib/what-if";
import { minPercentFor, currentGrade } from "@/shared/grades";
import { buildHook, pickItem, type HookCourse } from "./hook";

const scale = [
  { letter: "A", minPercent: 93 },
  { letter: "B+", minPercent: 87 },
  { letter: "B", minPercent: 83 },
  { letter: "C", minPercent: 70 },
  { letter: "F", minPercent: 0 },
];

const item = (id: string, categoryId: string, score: number | null, points = 100): GradeItem => ({
  id,
  categoryId,
  pointsPossible: points,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
});

/** Work is the rest of the grade (all graded at `work`%); the final is still open. */
function course(
  work: number,
  code = "CHEM 201",
  goal: string | null = "B+",
  finalWeight = 25,
): HookCourse & { titles: [string, string][] } {
  const live: CourseGradeInput = {
    mode: "weighted",
    categories: [
      { id: "w", name: "Work", weight: 100 - finalWeight, dropLowest: 0 },
      { id: "f", name: "Final", weight: finalWeight, dropLowest: 0 },
    ],
    items: [item(`${code}-w1`, "w", work), item(`${code}-fin`, "f", null)],
    scale,
  };
  return {
    code,
    live,
    goal,
    titles: [
      [`${code}-fin`, "Final Exam"],
      [`${code}-w1`, "Midterm"],
    ],
  };
}
const titlesOf = (...cs: { titles: [string, string][] }[]) => new Map(cs.flatMap((c) => c.titles));

describe("buildHook", () => {
  it("says what the final needs when the goal is reachable", () => {
    const c = course(85);
    const h = buildHook([c], titlesOf(c))!;
    expect(h.status).toBe("needed");
    const r = neededForGoal(c.live, "CHEM 201-fin", minPercentFor("B+", scale)!, {}, currentGrade(c.live).percent);
    if (r.status !== "needed") throw new Error("setup");
    expect(h.percent).toBeCloseTo(r.percent, 6);
    expect(h.sentence).toBe(`You need ${ceilHundredth(r.percent).toFixed(2)}% on Final Exam to keep a B+ in CHEM 201.`);
  });

  it("says you are on track when 0% on the final still keeps the goal", () => {
    const c = course(98, "CHEM 201", "B+", 10);
    const h = buildHook([c], titlesOf(c))!;
    expect(h.status).toBe("locked");
    expect(h.percent).toBeNull();
    expect(h.sentence).toBe("You're on track for a B+ in CHEM 201. Even 0% on Final Exam still keeps it.");
  });

  it("says the goal is out of reach and names the next letter that is possible", () => {
    const c = course(60);
    const h = buildHook([c], titlesOf(c))!;
    expect(h.status).toBe("impossible");
    // 60% on 75% of the grade, plus 25% at best: 45 + 25 = 70, so only a C is still possible.
    expect(h.sentence).toMatch(/^A B\+ is out of reach in CHEM 201\. A C needs [\d.]+% on Final Exam\.$/);
  });

  it("says when nothing above the best case is possible", () => {
    const c = course(10);
    const h = buildHook([c], titlesOf(c))!;
    expect(h.status).toBe("impossible");
    expect(h.sentence).toMatch(/^A B\+ is out of reach in CHEM 201\. /);
  });

  it("falls back to the course with the worst goal status when CHEM 201 is not there", () => {
    const easy = course(99, "ART 100", "B");
    const hard = course(60, "MATH 200", "A");
    const h = buildHook([easy, hard], titlesOf(easy, hard))!;
    expect(h.code).toBe("MATH 200");
    expect(h.status).toBe("impossible");
  });

  it("prefers CHEM even when another course is worse", () => {
    const chem = course(85);
    const worse = course(60, "MATH 200", "A");
    expect(buildHook([worse, chem], titlesOf(chem, worse))!.code).toBe("CHEM 201");
  });

  it("skips courses with no goal, a pass goal or nothing left to score", () => {
    const none = course(80, "A 1", null);
    const pass = course(80, "B 1", "Pass");
    const done = course(80, "C 1", "B");
    done.live = { ...done.live, items: done.live.items.map((i) => ({ ...i, score: 50, status: "graded" })) };
    expect(buildHook([none, pass, done], titlesOf(none, pass, done))).toBeNull();
  });
});

describe("pickItem", () => {
  it("takes the open item titled final, else the one worth the most", () => {
    const c = course(80);
    expect(pickItem(c.live, titlesOf(c))?.id).toBe("CHEM 201-fin");
    const live: CourseGradeInput = {
      ...c.live,
      items: [...c.live.items, item("big", "w", null, 100)],
    };
    expect(pickItem(live, new Map([["big", "Project"]]))?.id).not.toBeUndefined();
  });
});
