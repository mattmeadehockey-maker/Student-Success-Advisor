import { describe, expect, it } from "vitest";
import {
  courseStanding,
  currentGrade,
  itemShareOfFinal,
  projectedFinal,
  requiredAverage,
  UNCATEGORIZED_ID,
  whatIf,
} from "./engine";
import type { CourseGradeInput, GradeCategory, GradeItem } from "./types";

// --- builders --------------------------------------------------------------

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

const pct = (r: { percent: number | null }) => r.percent;

/**
 * Shared weighted fixture.
 *   HW 20%:      h1 9/10, h2 8/10        → 17/20 = 85%
 *   Quizzes 30%: q1 18/20                → 90%
 *   Exams 50%:   midterm /100, final /100 (both ungraded)
 */
function weightedCourse(): CourseGradeInput {
  return {
    mode: "weighted",
    categories: [cat("hw", 20), cat("quiz", 30), cat("exam", 50)],
    items: [
      graded("h1", "hw", 9, 10),
      graded("h2", "hw", 8, 10),
      graded("q1", "quiz", 18, 20),
      upcoming("midterm", "exam", 100),
      upcoming("final", "exam", 100),
    ],
  };
}

// --- currentGrade / projectedFinal ----------------------------------------

describe("points mode", () => {
  const course: CourseGradeInput = {
    mode: "points",
    categories: [],
    items: [graded("a", null, 18, 20), graded("b", null, 45, 50), upcoming("c", null, 30)],
  };

  it("current = earned / possible over graded items", () => {
    // (18 + 45) / (20 + 50) = 63/70 = 90%
    expect(pct(currentGrade(course))).toBeCloseTo(90, 9);
    expect(currentGrade(course).letter).toBe("A-");
  });

  it("projected counts ungraded as 0", () => {
    // 63 / 100 = 63%
    expect(pct(projectedFinal(course))).toBeCloseTo(63, 9);
    expect(projectedFinal(course).letter).toBe("D");
  });

  it("items with no category go in an Uncategorized bucket", () => {
    const cats = currentGrade(course).categories;
    expect(cats.map((c) => c.categoryId)).toEqual([UNCATEGORIZED_ID]);
  });

  it("returns null when nothing is graded", () => {
    const empty: CourseGradeInput = { mode: "points", categories: [], items: [upcoming("x", null, 10)] };
    expect(currentGrade(empty)).toMatchObject({ percent: null, letter: null });
  });
});

describe("weighted mode", () => {
  it("current renormalizes over categories with graded work", () => {
    // (85·20 + 90·30) / 50 = (1700 + 2700) / 50 = 88
    const r = currentGrade(weightedCourse());
    expect(r.percent).toBeCloseTo(88, 9);
    expect(r.letter).toBe("B+");
    const exam = r.categories.find((c) => c.categoryId === "exam")!;
    expect(exam.percent).toBeNull();
    expect(exam.contribution).toBeNull();
  });

  it("projected counts ungraded as 0 and uses the full 100% weight", () => {
    // (1700 + 2700 + 0·50) / 100 = 44
    const r = projectedFinal(weightedCourse());
    expect(r.percent).toBeCloseTo(44, 9);
    const contributions = Object.fromEntries(r.categories.map((c) => [c.categoryId, c.contribution]));
    expect(contributions.hw).toBeCloseTo(17, 9); // 85% × 20/100
    expect(contributions.quiz).toBeCloseTo(27, 9); // 90% × 30/100
    expect(contributions.exam).toBeCloseTo(0, 9);
  });

  it("empty categories are left out of both current and projected", () => {
    // HW 40% at 90%; Participation 10% has no items; Exams 50% ungraded.
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 40), cat("part", 10), cat("exam", 50)],
      items: [graded("h1", "hw", 9, 10), upcoming("e1", "exam", 100)],
    };
    // current: only HW → 90
    expect(pct(currentGrade(course))).toBeCloseTo(90, 9);
    // projected: (90·40 + 0·50) / 90 = 40
    expect(pct(projectedFinal(course))).toBeCloseTo(40, 9);
  });

  it("weights over 100 act as an extra-credit category (Canvas rule)", () => {
    // HW 50 @ 80%, Exams 50 @ 90%, Bonus 5 @ 100% → (4000 + 4500 + 500) / 100 = 90
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 50), cat("exam", 50), cat("bonus", 5)],
      items: [graded("h", "hw", 8, 10), graded("e", "exam", 90, 100), graded("b", "bonus", 1, 1)],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(90, 9);

    // Exams not graded yet: active weight 55 < 100 → (4000 + 500) / 55 = 81.8181…
    const partial = { ...course, items: [course.items[0], upcoming("e", "exam", 100), course.items[2]] };
    expect(pct(currentGrade(partial))).toBeCloseTo(4500 / 55, 9);
  });

  it("ignores weight-0 categories", () => {
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 100), cat("practice", 0)],
      items: [graded("h", "hw", 7, 10), graded("p", "practice", 0, 10)],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(70, 9);
  });
});

// --- excused / missing / extra credit -------------------------------------

describe("status handling", () => {
  it("excused is removed from numerator and denominator", () => {
    // 8/10, (excused /10), 9/10 → 17/20 = 85
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 8, 10), { ...upcoming("b", null, 10), status: "excused" }, graded("c", null, 9, 10)],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(85, 9);
    expect(pct(projectedFinal(course))).toBeCloseTo(85, 9);
  });

  it("an excused item with a stray score is still excluded", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 8, 10), graded("b", null, 0, 10, { status: "excused" })],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(80, 9);
  });

  it("missing counts as 0 in the current grade", () => {
    // 10/10 + missing /10 → 10/20 = 50
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 10, 10), { ...upcoming("b", null, 10), status: "missing" }],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(50, 9);
  });

  it("a recorded score counts even if status is 'submitted' or 'missing'", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [
        graded("a", null, 6, 10, { status: "submitted" }),
        graded("b", null, 4, 10, { status: "missing" }), // late, graded after all
      ],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(50, 9);
  });

  it("extra credit adds to the numerator only (points)", () => {
    // 40/50 + EC 5 → 45/50 = 90
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 40, 50), graded("ec", null, 5, 5, { isExtraCredit: true })],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(90, 9);
  });

  it("ungraded extra credit doesn't lower the projection", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 40, 50), upcoming("ec", null, 5, { isExtraCredit: true })],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(80, 9);
    expect(pct(projectedFinal(course))).toBeCloseTo(80, 9);
  });

  it("extra credit inside a weighted category", () => {
    // HW 50%: 16/20 + EC 2 → 18/20 = 90%; Exams 50%: 80/100 = 80%
    // (90·50 + 80·50) / 100 = 85
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 50), cat("exam", 50)],
      items: [
        graded("h", "hw", 16, 20),
        graded("ec", "hw", 2, 2, { isExtraCredit: true }),
        graded("e", "exam", 80, 100),
      ],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(85, 9);
  });

  it("a 0-point item with a score acts as extra credit", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 40, 50), graded("bonus", null, 3, 0)],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(86, 9); // 43/50
  });
});

// --- drop lowest -----------------------------------------------------------

describe("drop lowest", () => {
  it("drops the item that maximizes the grade, not the lowest percent", () => {
    // 9/10 (90%), 1/2 (50%), 70/100 (70%), drop 1:
    //   drop 1/2   → 79/110 = 71.82%
    //   drop 70/100 → 10/12 = 83.33%   ← best
    //   drop 9/10  → 71/102 = 69.61%
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("quiz", 0, 1)],
      items: [graded("a", "quiz", 9, 10), graded("b", "quiz", 1, 2), graded("c", "quiz", 70, 100)],
    };
    const r = currentGrade(course);
    expect(r.percent).toBeCloseTo((10 / 12) * 100, 9);
    expect(r.categories[0].droppedItemIds).toEqual(["c"]);
    expect(r.categories[0].countedItemIds.sort()).toEqual(["a", "b"]);
  });

  it("with equal point values it drops the lowest score", () => {
    // 7, 9, 4, 10 out of 10, drop 2 → keep 9 + 10 = 19/20 = 95
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("hw", 0, 2)],
      items: [graded("a", "hw", 7, 10), graded("b", "hw", 9, 10), graded("c", "hw", 4, 10), graded("d", "hw", 10, 10)],
    };
    const r = currentGrade(course);
    expect(r.percent).toBeCloseTo(95, 9);
    expect(r.categories[0].droppedItemIds.sort()).toEqual(["a", "c"]);
  });

  it("current drops among graded; projected drops the zeros", () => {
    // q1 8/10, q2 6/10, q3 ungraded /10, drop 1
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("quiz", 0, 1)],
      items: [graded("q1", "quiz", 8, 10), graded("q2", "quiz", 6, 10), upcoming("q3", "quiz", 10)],
    };
    // current: keep q1 → 80
    expect(pct(currentGrade(course))).toBeCloseTo(80, 9);
    // projected: q3 = 0 is dropped → 14/20 = 70
    const proj = projectedFinal(course);
    expect(proj.percent).toBeCloseTo(70, 9);
    expect(proj.categories[0].droppedItemIds).toEqual(["q3"]);
  });

  it("always keeps at least one item", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("quiz", 0, 5)],
      items: [graded("q1", "quiz", 8, 10), graded("q2", "quiz", 6, 10)],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(80, 9);
  });

  it("never-drop items stay in", () => {
    // a 2/10 (never drop), b 5/10, c 9/10, drop 1 → drop b → 11/20 = 55
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("hw", 0, 1)],
      items: [graded("a", "hw", 2, 10, { neverDrop: true }), graded("b", "hw", 5, 10), graded("c", "hw", 9, 10)],
    };
    const r = currentGrade(course);
    expect(r.percent).toBeCloseTo(55, 9);
    expect(r.categories[0].droppedItemIds).toEqual(["b"]);
  });

  it("extra-credit items are never dropped and don't use up a drop", () => {
    // 6/10, 8/10, EC 1/1, drop 1 → drop 6/10 → (8 + 1)/10 = 90
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("hw", 0, 1)],
      items: [graded("a", "hw", 6, 10), graded("b", "hw", 8, 10), graded("ec", "hw", 1, 1, { isExtraCredit: true })],
    };
    const r = currentGrade(course);
    expect(r.percent).toBeCloseTo(90, 9);
    expect(r.categories[0].droppedItemIds).toEqual(["a"]);
  });

  it("drops inside a weighted category", () => {
    // HW 40% drop 1: 5/10, 9/10, 10/10 → 19/20 = 95%; Exam 60%: 75/100
    // (95·40 + 75·60) / 100 = 38 + 45 = 83
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 40, 1), cat("exam", 60)],
      items: [
        graded("h1", "hw", 5, 10),
        graded("h2", "hw", 9, 10),
        graded("h3", "hw", 10, 10),
        graded("e", "exam", 75, 100),
      ],
    };
    expect(pct(currentGrade(course))).toBeCloseTo(83, 9);
  });
});

// --- whatIf ----------------------------------------------------------------

describe("whatIf", () => {
  it("applies hypothetical scores to final and current", () => {
    // midterm = 90/100, final still ungraded
    const r = whatIf(weightedCourse(), { midterm: 90 });
    // final: exams = 90/200 = 45% → 1700 + 2700 + 45·50 = 6650 / 100 = 66.5
    expect(r.final.percent).toBeCloseTo(66.5, 9);
    // current: exams = 90/100 = 90% → (1700 + 2700 + 4500) / 100 = 89
    expect(r.current.percent).toBeCloseTo(89, 9);
  });

  it("scores on every remaining item give the full final", () => {
    // both exams 95 → 44 + 0.5·95 = 91.5
    const r = whatIf(weightedCourse(), { midterm: 95, final: 95 });
    expect(r.final.percent).toBeCloseTo(91.5, 9);
    expect(r.current.percent).toBeCloseTo(91.5, 9);
    expect(r.final.letter).toBe("A-");
  });

  it("can override an already-graded item", () => {
    // h2 8 → 10: HW 19/20 = 95% → current (1900 + 2700) / 50 = 92
    expect(whatIf(weightedCourse(), { h2: 10 }).current.percent).toBeCloseTo(92, 9);
  });

  it("ignores overrides on excused items", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 8, 10), { ...upcoming("b", null, 10), status: "excused" }],
    };
    expect(whatIf(course, { b: 0 }).final.percent).toBeCloseTo(80, 9);
  });

  it("does not mutate the input", () => {
    const course = weightedCourse();
    const before = JSON.stringify(course);
    whatIf(course, { midterm: 50 });
    requiredAverage(course, 90);
    expect(JSON.stringify(course)).toBe(before);
  });
});

// --- requiredAverage -------------------------------------------------------

describe("requiredAverage", () => {
  // weightedCourse: final = 44 + 0.5·x, where x = uniform % on both exams
  it("achievable: 90 needs 92% on the exams", () => {
    const r = requiredAverage(weightedCourse(), 90);
    expect(r.status).toBe("achievable");
    expect(r.requiredPercent).toBeCloseTo(92, 6);
    expect(r.floorPercent).toBeCloseTo(44, 9);
    expect(r.ceilingPercent).toBeCloseTo(94, 9);
    expect(r.remainingItemIds).toEqual(["midterm", "final"]);
  });

  it("achievable: 93 needs 98%", () => {
    expect(requiredAverage(weightedCourse(), 93).requiredPercent).toBeCloseTo(98, 6);
  });

  it("impossible above 100%: 97.5 needs 107%", () => {
    const r = requiredAverage(weightedCourse(), 97.5);
    expect(r.status).toBe("impossible");
    expect(r.requiredPercent).toBeCloseTo(107, 6);
  });

  it("impossible and out of range returns null", () => {
    // Even 1000% on the exams: 44 + 500 = 544 — use a target only reachable above that
    const r = requiredAverage(weightedCourse(), 600);
    expect(r.status).toBe("impossible");
    expect(r.requiredPercent).toBeNull();
  });

  it("locked in when 0% on the rest still reaches the target", () => {
    const r = requiredAverage(weightedCourse(), 40);
    expect(r.status).toBe("locked");
    expect(r.requiredPercent).toBe(0);
  });

  it("exactly at the floor counts as locked", () => {
    expect(requiredAverage(weightedCourse(), 44).status).toBe("locked");
  });

  it("no remaining work: locked or impossible from the final grade", () => {
    const done: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 85, 100)],
    };
    expect(requiredAverage(done, 80)).toMatchObject({ status: "locked", requiredPercent: null });
    expect(requiredAverage(done, 90)).toMatchObject({ status: "impossible", requiredPercent: null });
  });

  it("accounts for drop-lowest", () => {
    // q1 8/10, q2 6/10, q3 ungraded /10, drop 1.
    // For q3 ≥ 6 pts, q2 is dropped: (8 + x/10) / 20 = 0.8 → x = 80
    const course: CourseGradeInput = {
      mode: "points",
      categories: [cat("quiz", 0, 1)],
      items: [graded("q1", "quiz", 8, 10), graded("q2", "quiz", 6, 10), upcoming("q3", "quiz", 10)],
    };
    expect(requiredAverage(course, 80).requiredPercent).toBeCloseTo(80, 6);
    // 70: dropping the zero already gives 14/20 = 70 → locked
    expect(requiredAverage(course, 70).status).toBe("locked");
  });

  it("extra credit and excused items aren't remaining work", () => {
    // 40/50 + b /50 + EC /5 + excused /50 → (40 + b)/100 = 0.9 → b = 50 → 100%
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [
        graded("a", null, 40, 50),
        upcoming("b", null, 50),
        upcoming("ec", null, 5, { isExtraCredit: true }),
        { ...upcoming("x", null, 50), status: "excused" },
      ],
    };
    const r = requiredAverage(course, 90);
    expect(r.remainingItemIds).toEqual(["b"]);
    expect(r.requiredPercent).toBeCloseTo(100, 6);
    expect(r.status).toBe("achievable");
  });

  it("missing items aren't remaining work (they're already 0)", () => {
    // 45/50 + missing /50 → stuck at 45%
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 45, 50), { ...upcoming("m", null, 50), status: "missing" }],
    };
    expect(requiredAverage(course, 60)).toMatchObject({ status: "impossible", remainingItemIds: [] });
  });
});

// --- itemShareOfFinal ------------------------------------------------------

describe("itemShareOfFinal", () => {
  it("weighted: category weight × item's share of the category", () => {
    const course = weightedCourse();
    expect(itemShareOfFinal(course, "h1")).toBeCloseTo(10, 9); // 20% × 10/20
    expect(itemShareOfFinal(course, "q1")).toBeCloseTo(30, 9); // 30% × 20/20
    expect(itemShareOfFinal(course, "final")).toBeCloseTo(25, 9); // 50% × 100/200
  });

  it("weighted: rescales when a category has no items", () => {
    // HW 40 (one item), Participation 10 (empty), Exam 50 → denom 90
    const course: CourseGradeInput = {
      mode: "weighted",
      categories: [cat("hw", 40), cat("part", 10), cat("exam", 50)],
      items: [graded("h1", "hw", 9, 10), upcoming("e1", "exam", 100)],
    };
    expect(itemShareOfFinal(course, "e1")).toBeCloseTo((50 / 90) * 100, 9);
  });

  it("points: item points / total points", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [graded("a", null, 18, 20), upcoming("b", null, 80)],
    };
    expect(itemShareOfFinal(course, "b")).toBeCloseTo(80, 9);
  });

  it("extra credit, excused and unknown items are worth 0", () => {
    const course: CourseGradeInput = {
      mode: "points",
      categories: [],
      items: [
        graded("a", null, 18, 20),
        upcoming("ec", null, 5, { isExtraCredit: true }),
        { ...upcoming("x", null, 10), status: "excused" },
      ],
    };
    expect(itemShareOfFinal(course, "ec")).toBe(0);
    expect(itemShareOfFinal(course, "x")).toBe(0);
    expect(itemShareOfFinal(course, "nope")).toBe(0);
  });
});

// --- courseStanding --------------------------------------------------------

describe("courseStanding", () => {
  const base = { targetPercent: 90, floorPercent: 0, ceilingPercent: 100, remainingItemIds: ["x"] };

  it("locked → on-track, impossible → at-risk", () => {
    expect(courseStanding(80, { ...base, status: "locked", requiredPercent: 0 })).toBe("on-track");
    expect(courseStanding(95, { ...base, status: "impossible", requiredPercent: 110 })).toBe("at-risk");
  });

  it("compares required average with current grade", () => {
    const req = (p: number) => ({ ...base, status: "achievable" as const, requiredPercent: p });
    expect(courseStanding(90, req(88))).toBe("on-track");
    expect(courseStanding(90, req(90))).toBe("on-track");
    expect(courseStanding(90, req(93))).toBe("watch");
    expect(courseStanding(90, req(93.5))).toBe("at-risk");
    expect(courseStanding(null, req(85))).toBe("no-data");
  });
});
