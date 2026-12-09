import { describe, expect, it } from "vitest";
import { computeGrade } from "./engine";
import { selectKept, type DropCandidate } from "./drop";
import type { CourseGradeInput, GradeItem } from "./types";

const c = (id: string, score: number, possible: number): DropCandidate => ({ id, score, possible });
const ids = (kept: DropCandidate[]) => kept.map((k) => k.id).sort();
const ratio = (kept: DropCandidate[]) =>
  kept.reduce((s, k) => s + k.score, 0) / kept.reduce((s, k) => s + k.possible, 0);

/** The best possible kept set by trying every one (what Canvas's "drop the scores that help most" means). */
function bestByBruteForce(cands: DropCandidate[], keep: number): number {
  let best = -Infinity;
  const n = cands.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const picked = cands.filter((_, i) => mask & (1 << i));
    if (picked.length !== keep) continue;
    best = Math.max(best, ratio(picked));
  }
  return best;
}

describe("drop-lowest picks the drops that leave the highest percentage", () => {
  it("a 10-point and a 100-point quiz: the lowest percent is not always the one to drop", () => {
    // 9/10, 1/2, 70/100, drop 1: dropping the 70/100 gives 10/12 = 83.3%; dropping the 1/2 only gives 79/110 = 71.8%.
    const kept = selectKept([c("a", 9, 10), c("b", 1, 2), c("c", 70, 100)], 2);
    expect(ids(kept)).toEqual(["a", "b"]);
    expect(ratio(kept)).toBeCloseTo(10 / 12, 10);
  });

  it("with equal points it simply drops the lowest scores", () => {
    const kept = selectKept([c("a", 10, 10), c("b", 3, 10), c("c", 8, 10), c("d", 6, 10)], 2);
    expect(ids(kept)).toEqual(["a", "c"]);
  });

  it("drop 2 of 5 with mixed points keeps the best-percentage set", () => {
    const cands = [c("q1", 18, 20), c("q2", 4, 5), c("q3", 40, 100), c("q4", 7, 10), c("q5", 2, 5)];
    const kept = selectKept(cands, 3);
    expect(ratio(kept)).toBeCloseTo(bestByBruteForce(cands, 3), 10);
    expect(ids(kept)).toEqual(["q1", "q2", "q4"]);
  });

  it("ties keep the earlier item, so the same input always gives the same drops", () => {
    const kept = selectKept([c("first", 5, 10), c("second", 5, 10), c("third", 9, 10)], 2);
    expect(ids(kept)).toEqual(["first", "third"]);
    expect(selectKept([c("first", 5, 10), c("second", 5, 10), c("third", 9, 10)], 2)).toEqual(kept);
  });

  it("keeps everything when nothing needs dropping, and nothing when asked to keep none", () => {
    const cands = [c("a", 1, 2), c("b", 3, 4)];
    expect(ids(selectKept(cands, 2))).toEqual(["a", "b"]);
    expect(ids(selectKept(cands, 5))).toEqual(["a", "b"]);
    expect(selectKept(cands, 0)).toEqual([]);
  });

  it("counts always-kept work in the percentage when choosing what to drop", () => {
    // A big never-drop exam changes which small quiz is best to drop.
    const fixed = { score: 90, possible: 100 };
    const kept = selectKept([c("a", 9, 10), c("b", 30, 50), c("c", 1, 10)], 1, fixed);
    expect(ids(kept)).toEqual(["a"]);
  });

  it("never does worse than any other way of dropping, on many random cases", () => {
    let seed = 12345;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let t = 0; t < 300; t++) {
      const n = 2 + Math.floor(rand() * 6);
      const cands = Array.from({ length: n }, (_, i) => {
        const possible = [2, 5, 10, 20, 50, 100][Math.floor(rand() * 6)];
        return c(`i${i}`, Math.round(rand() * possible * 4) / 4, possible);
      });
      const keep = 1 + Math.floor(rand() * (n - 1));
      expect(ratio(selectKept(cands, keep))).toBeGreaterThanOrEqual(bestByBruteForce(cands, keep) - 1e-9);
    }
  });
});

const item = (id: string, score: number | null, possible: number, extra: Partial<GradeItem> = {}): GradeItem => ({
  id,
  categoryId: "quizzes",
  pointsPossible: possible,
  score,
  status: score === null ? "upcoming" : "graded",
  isExtraCredit: false,
  neverDrop: false,
  ...extra,
});
const course = (items: GradeItem[], dropLowest: number): CourseGradeInput => ({
  mode: "weighted",
  categories: [{ id: "quizzes", name: "Quizzes", weight: 100, dropLowest }],
  items,
});

describe("how the grade engine uses the drop rule", () => {
  it("drops the score that helps most, not the lowest percent", () => {
    const input = course([item("a", 9, 10), item("b", 1, 2), item("c", 70, 100)], 1);
    const r = computeGrade(input, "exclude");
    expect(r.percent).toBeCloseTo((10 / 12) * 100, 6);
    expect(r.categories[0].droppedItemIds).toEqual(["c"]);
  });

  it("leaves extra credit out of the drop but adds its points", () => {
    const input = course([item("a", 8, 10), item("b", 4, 10), item("x", 2, 0, { isExtraCredit: true })], 1);
    const r = computeGrade(input, "exclude");
    // b is dropped; a counts 8/10; the bonus adds 2 points to the numerator only: 10/10.
    expect(r.categories[0].droppedItemIds).toEqual(["b"]);
    expect(r.percent).toBeCloseTo(100, 6);
  });

  it("does not count excused work as something that could be dropped", () => {
    const input = course(
      [item("a", 9, 10), item("e", null, 10, { status: "excused" }), item("c", 5, 10), item("d", 7, 10)],
      1,
    );
    const r = computeGrade(input, "exclude");
    expect(r.categories[0].droppedItemIds).toEqual(["c"]);
    expect(r.percent).toBeCloseTo((16 / 20) * 100, 6);
  });

  it("never drops everything, and never drops a never-drop item", () => {
    expect(computeGrade(course([item("a", 3, 10)], 5), "exclude").categories[0].droppedItemIds).toEqual([]);
    const input = course([item("a", 2, 10, { neverDrop: true }), item("b", 9, 10), item("c", 1, 10)], 1);
    expect(computeGrade(input, "exclude").categories[0].droppedItemIds).toEqual(["c"]);
  });

  it("with the final grade policy, missing work counts as 0 and is the first to go", () => {
    const input = course([item("a", 9, 10), item("b", 8, 10), item("later", null, 10)], 1);
    const r = computeGrade(input, "zero");
    expect(r.categories[0].droppedItemIds).toEqual(["later"]);
    expect(r.percent).toBeCloseTo(85, 6);
  });
});
