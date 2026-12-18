import { describe, expect, it } from "vitest";
import { currentGrade, requiredAverage } from "./engine";
import { dropNotes, highestReachable, lastChange, levers, paceProjection, realisticPlan, scoreGoal } from "./insights";
import { pathSummary } from "./narrative";
import type { CourseGradeInput, GradeCategory, GradeItem } from "./types";

function cat(id: string, weight: number, dropLowest = 0): GradeCategory {
  return { id, name: id, weight, dropLowest };
}
function graded(
  id: string,
  categoryId: string | null,
  score: number,
  possible: number,
  extra: Partial<GradeItem> = {},
): GradeItem {
  return { id, categoryId, score, pointsPossible: possible, status: "graded", isExtraCredit: false, ...extra };
}
function upcoming(id: string, categoryId: string | null, possible: number, extra: Partial<GradeItem> = {}): GradeItem {
  return { id, categoryId, score: null, pointsPossible: possible, status: "upcoming", isExtraCredit: false, ...extra };
}

/**
 *   HW 20%:      h1 9/10, h2 8/10 (85%), hw3 upcoming /10
 *   Quizzes 30%: q1 18/20 (90%)
 *   Exams 50%:   midterm, final (upcoming, /100 each, 25% of the grade each)
 * Current grade 88%. Pace is 88%.
 */
function course(): CourseGradeInput {
  return {
    mode: "weighted",
    categories: [cat("hw", 20), cat("quiz", 30), cat("exam", 50)],
    items: [
      graded("h1", "hw", 9, 10),
      graded("h2", "hw", 8, 10),
      upcoming("hw3", "hw", 10),
      graded("q1", "quiz", 18, 20),
      upcoming("midterm", "exam", 100),
      upcoming("final", "exam", 100),
    ],
  };
}

describe("paceProjection", () => {
  it("applies each category's average, falling back to the overall grade", () => {
    const pace = paceProjection(course());
    expect(pace.assumedPercent.hw3).toBeCloseTo(85, 9); // HW average
    expect(pace.assumedPercent.midterm).toBeCloseTo(88, 9); // exams have no grades: overall
    expect(pace.percent).toBeCloseTo(88, 9);
    expect(pace.letter).toBe("B+");
  });

  it("is null when nothing has been graded", () => {
    const empty: CourseGradeInput = { mode: "weighted", categories: [cat("a", 100)], items: [upcoming("x", "a", 10)] };
    expect(paceProjection(empty).percent).toBeNull();
  });

  it("equals the final grade when nothing is left", () => {
    const done: CourseGradeInput = { mode: "points", categories: [], items: [graded("a", null, 45, 50)] };
    expect(paceProjection(done).percent).toBeCloseTo(90, 9);
  });

  it("caps an above-100 category average at 100", () => {
    const input: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [
        graded("a", null, 10, 10),
        graded("bonus", null, 5, 10, { isExtraCredit: true }),
        upcoming("c", null, 10),
      ],
    };
    expect(paceProjection(input).assumedPercent.c).toBe(100);
  });
});

describe("realisticPlan", () => {
  it("is on-pace when the usual average already reaches the target", () => {
    const plan = realisticPlan(course(), 85);
    expect(plan.status).toBe("on-pace");
    expect(plan.percentByItem.midterm).toBeCloseTo(88, 9);
  });

  it("puts the extra effort in the category with the most grade left", () => {
    const plan = realisticPlan(course(), 93);
    expect(plan.status).toBe("needs-focus");
    expect(plan.focusCategoryId).toBe("exam");
    // 0.2·85 + 0.3·90 + 0.5·p = 93 → p = 98
    expect(plan.focusPercent).toBeCloseTo(98, 5);
    expect(plan.percentByItem.midterm).toBeCloseTo(98, 5);
    expect(plan.percentByItem.final).toBeCloseTo(98, 5);
    expect(plan.percentByItem.hw3).toBeCloseTo(85, 9); // other categories stay at pace
  });

  it("falls back to one needed average everywhere when a perfect focus category isn't enough", () => {
    // Needs 96.47% on everything to reach A; pace on the rest is 85/90, so 100% on exams alone gets 94 < 93.5? use a harder target.
    const input = course();
    const hard = 94.5; // 100% on exams alone → 94.0; uniform average achieves it
    const plan = realisticPlan(input, hard);
    expect(plan.status).toBe("stretch");
    const needed = requiredAverage(input, hard).requiredPercent!;
    expect(plan.percentByItem.midterm).toBeCloseTo(needed, 9);
    expect(plan.percentByItem.hw3).toBeCloseTo(needed, 9);
  });

  it("returns no plan when the target is out of reach", () => {
    const plan = realisticPlan(course(), 99);
    expect(plan.status).toBe("stretch");
    expect(plan.percentByItem).toEqual({});
  });

  it("handles nothing left and nothing graded", () => {
    const done: CourseGradeInput = { mode: "points", categories: [], items: [graded("a", null, 9, 10)] };
    expect(realisticPlan(done, 95).status).toBe("none-left");
    const fresh: CourseGradeInput = { mode: "points", categories: [], items: [upcoming("a", null, 10)] };
    expect(realisticPlan(fresh, 90).status).toBe("no-basis");
  });
});

describe("levers", () => {
  it("ranks remaining work by what it's worth", () => {
    const ranked = levers(course());
    expect(
      ranked
        .map((l) => l.itemId)
        .slice(0, 2)
        .sort(),
    ).toEqual(["final", "midterm"]);
    expect(ranked[0].shareOfFinal).toBeCloseTo(25, 9);
    expect(ranked[0].perTenPercent).toBeCloseTo(2.5, 9);
    expect(ranked.at(-1)!.itemId).toBe("hw3");
    expect(ranked.at(-1)!.shareOfFinal).toBeCloseTo(20 / 3, 9);
  });

  it("is empty when nothing is left", () => {
    const done: CourseGradeInput = { mode: "points", categories: [], items: [graded("a", null, 9, 10)] };
    expect(levers(done)).toEqual([]);
  });
});

describe("highestReachable", () => {
  it("names the best letter still possible and what it takes", () => {
    const r = highestReachable(course()); // 100% on everything left → 95%
    expect(r.ceilingPercent).toBeCloseTo(95, 9);
    expect(r.letter).toBe("A");
    expect(r.requiredPercent).toBeCloseTo(96.47, 1);
  });

  it("steps down when the top letters are gone", () => {
    const input: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 50, 100), upcoming("b", null, 100)],
    };
    const r = highestReachable(input); // best case 150/200 = 75%
    expect(r.letter).toBe("C");
    expect(r.requiredPercent).toBeCloseTo(96, 5);
  });

  it("is the final letter when nothing is left", () => {
    const done: CourseGradeInput = { mode: "points", categories: [], items: [graded("a", null, 84, 100)] };
    const r = highestReachable(done);
    expect(r.letter).toBe("B");
    expect(r.requiredPercent).toBeNull();
  });
});

describe("dropNotes", () => {
  it("lists what a drop-lowest rule is dropping now", () => {
    const input: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("quiz", 100, 1)],
      items: [graded("q1", "quiz", 5, 10), graded("q2", "quiz", 9, 10), graded("q3", "quiz", 8, 10)],
    };
    expect(currentGrade(input).categories[0].droppedItemIds).toEqual(["q1"]);
    expect(dropNotes(input)).toEqual([
      { categoryId: "quiz", categoryName: "quiz", dropLowest: 1, dropped: [{ itemId: "q1", percent: 50 }] },
    ]);
  });

  it("skips categories without a drop rule", () => {
    expect(dropNotes(course())).toEqual([]);
  });
});

describe("scoreGoal", () => {
  it("gives the realistic score for an upcoming item, rounded up", () => {
    expect(scoreGoal(course(), 93, "midterm")).toEqual({ aimPercent: 98, stretch: true });
  });

  it("is not a stretch when pace already gets there", () => {
    expect(scoreGoal(course(), 85, "midterm")).toEqual({ aimPercent: 88, stretch: false });
  });

  it("is 0 when the target is locked in", () => {
    const input = course();
    expect(scoreGoal(input, 35, "midterm")).toEqual({ aimPercent: 0, stretch: false });
  });

  it("is null for graded items and has no aim when the target is out of reach", () => {
    expect(scoreGoal(course(), 93, "h1")).toBeNull();
    expect(scoreGoal(course(), 99, "midterm")).toEqual({ aimPercent: null, stretch: false });
  });
});

describe("lastChange", () => {
  it("is the difference between the last two points", () => {
    expect(lastChange([{ percent: 80 }, { percent: 85 }, { percent: 83.5 }])).toBeCloseTo(-1.5, 9);
  });
  it("needs two points", () => {
    expect(lastChange([{ percent: 80 }])).toBeNull();
    expect(lastChange([])).toBeNull();
  });
});

describe("pathSummary", () => {
  const base = (target: number, letter: string) => {
    const input = course();
    const current = currentGrade(input);
    return {
      currentPercent: current.percent,
      currentLetter: current.letter,
      targetLetter: letter,
      required: requiredAverage(input, target),
      pace: paceProjection(input),
      plan: realisticPlan(input, target),
      reachable: highestReachable(input),
    };
  };

  it("says you're on track when the needed average is at or below your average", () => {
    const s = pathSummary(base(85, "B"));
    expect(s.tone).toBe("good");
    expect(s.headline).toContain("You're at 88.00% (B+)");
    expect(s.detail).toContain("on track");
  });

  it("talks about passing, not a letter, for a Pass / Fail target", () => {
    const s = pathSummary(base(5, "Pass"));
    expect(s.headline).toBe("Passing is locked in.");
    expect(s.short).toBe("Passing is locked in");
    const hard = pathSummary(base(93, "Pass"));
    expect(hard.headline).toContain("To finish with a passing grade you need");
  });

  it("names the category that carries the effort", () => {
    const s = pathSummary(base(93, "A"));
    expect(s.tone).toBe("risk");
    expect(s.headline).toContain("about 97%"); // uniform average needed: 96.47 → 97
    expect(s.detail).toContain("a real stretch");
    expect(s.detail).toContain("comes down to exam: about 98%");
  });

  it("explains an unreachable target and offers the best letter", () => {
    const s = pathSummary(base(99, "A+"));
    expect(s.headline).toBe("A+ is out of reach.");
    expect(s.detail).toContain("finishes at 95.00%");
    expect(s.detail).toContain("highest letter still possible is A");
  });

  it("handles a locked-in target and an empty course", () => {
    const s = pathSummary(base(35, "F"));
    expect(s.tone).toBe("good");
    expect(s.headline).toBe("F is locked in.");
    const input: CourseGradeInput = { mode: "points", categories: [], items: [upcoming("a", null, 10)] };
    const none = pathSummary({
      currentPercent: null,
      currentLetter: null,
      targetLetter: "A",
      required: requiredAverage(input, 93),
      pace: paceProjection(input),
      plan: realisticPlan(input, 93),
      reachable: highestReachable(input),
    });
    expect(none.headline).toBe("No grades yet.");
    expect(none.tone).toBe("neutral");
  });
});
