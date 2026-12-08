import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { cumulativeBase, gpaPath } from "./gpa-path";
import { course, type ItemSpec } from "@/shared/stats/test-fixtures";

const rows = [...DEFAULT_SCALE_ROWS];

/** One category of equal items: the given scores, then `left` still to come. */
function equalItems(id: string, scores: number[], left: number, credits: number | null = 3) {
  const items: ItemSpec[] = [
    ...scores.map((percent, i): ItemSpec => ({ title: `Work ${i + 1}`, category: "Homework", percent, week: i + 1 })),
    ...Array.from({ length: left }, (_, i): ItemSpec => ({
      title: `Work ${scores.length + i + 1}`,
      category: "Homework",
      percent: null,
      week: scores.length + i + 1,
    })),
  ];
  return course(id, id.toUpperCase(), "#000", { credits, categories: [{ name: "Homework", weight: 100 }], items });
}

describe("gpaPath", () => {
  const base = { gpa: 3.2, credits: 60, qualityPoints: 192 };

  it("works out the semester GPA needed to reach a target", () => {
    const path = gpaPath(base, 3.5, 60, 4);
    expect(path.status).toBe("reachable");
    expect(path).toMatchObject({ needed: expect.closeTo(3.8, 6), best: expect.closeTo(3.6, 6) });
  });

  it("says when the target is out of reach", () => {
    const path = gpaPath(base, 3.9, 60, 4);
    expect(path.status).toBe("out-of-reach");
    expect((path as { needed: number }).needed).toBeCloseTo(4.6);
  });

  it("says when the target is already secure", () => {
    expect(gpaPath(base, 1, 10, 4)).toMatchObject({ status: "secure", needed: 0 });
  });

  it("starts from nothing when there are no graded credits yet", () => {
    expect(gpaPath({ gpa: null, credits: 0, qualityPoints: 0 }, 3, 30, 4)).toMatchObject({
      status: "reachable",
      needed: 3,
    });
  });

  it("rejects inputs that make no sense", () => {
    expect(gpaPath(base, 4.5, 30, 4).status).toBe("invalid");
    expect(gpaPath(base, -1, 30, 4).status).toBe("invalid");
    expect(gpaPath(base, 3, 0, 4).status).toBe("invalid");
    expect(gpaPath(base, 3, 2.5, 4).status).toBe("invalid");
    expect(gpaPath(base, Number.NaN, 30, 4).status).toBe("invalid");
  });
});

describe("cumulativeBase", () => {
  it("adds the earlier GPA to every course, using the GPA function's own numbers", () => {
    const base = cumulativeBase([equalItems("a", [100, 100, 100, 100, 100], 0)], rows, { gpa: 3, credits: 60 });
    expect(base.credits).toBe(63);
    expect(base.qualityPoints).toBeCloseTo(3 * 60 + 4 * 3);
    expect(base.gpa).toBe(3.05);
  });

  it("is empty with nothing counted", () => {
    expect(cumulativeBase([], rows, null)).toEqual({ gpa: null, credits: 0, qualityPoints: 0, earlier: null });
  });
});
