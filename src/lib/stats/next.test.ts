import { describe, expect, it } from "vitest";
import { DEFAULT_SCALE_ROWS } from "@/lib/gpa";
import { cumulativeBase, focusRanking, gpaPath, gpaSensitivity, realismOf, safetyNets } from "./next";
import {
  buildEmptySemester,
  buildSemester,
  course,
  FIXTURE_START,
  FIXTURE_TIME_ZONE,
  type ItemSpec,
} from "./test-fixtures";

const ctx = { timeZone: FIXTURE_TIME_ZONE, semesterStart: FIXTURE_START };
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

describe("realismOf", () => {
  it("compares what is needed with the recent average", () => {
    expect(realismOf(86, 85)).toBe("within"); // needed <= recent + 2
    expect(realismOf(87, 85)).toBe("within");
    expect(realismOf(91, 85)).toBe("stretch"); // <= recent + 6
    expect(realismOf(92, 85)).toBe("unlikely");
    expect(realismOf(101, 99)).toBe("unlikely"); // above 100 is out of reach whatever the recent average
    expect(realismOf(null, 85)).toBe("unlikely");
  });
});

describe("focusRanking", () => {
  it("calls a course Within reach when the needed average is near its recent scores", () => {
    // Scores 60, 80, 90, 90, 90 = 82 (B-). B needs 85.5 on the last 2; the last 3 scores average 90.
    const row = focusRanking([equalItems("a", [60, 80, 90, 90, 90], 2)], rows, ctx).rows[0];
    expect(row).toMatchObject({ letter: "B-", nextLetter: "B", realism: "within" });
    expect(row.needed).toBeCloseTo(85.5);
    expect(row.recent).toBeCloseTo(90);
    expect(row.gapToNext).toBeCloseTo(1);
  });

  it("calls it a Stretch, or Unlikely, as the gap grows", () => {
    expect(focusRanking([equalItems("a", [90, 80, 80, 80, 80], 2)], rows, ctx).rows[0].realism).toBe("stretch");
    expect(focusRanking([equalItems("a", [90, 90, 90, 50, 70], 2)], rows, ctx).rows[0].realism).toBe("unlikely");
  });

  it("marks a course at the top letter Safe and shows what it takes to keep it", () => {
    const row = focusRanking([equalItems("a", [100, 100, 100, 100, 100], 2)], rows, ctx).rows[0];
    expect(row).toMatchObject({ letter: "A", nextLetter: null, realism: "safe", gain: null });
    expect(row.keepNeeded).toBeCloseTo(75.5); // (500 + 2x) / 7 = 93
  });

  it("has no label when no work is left", () => {
    const row = focusRanking([equalItems("a", [60, 80, 90, 90, 90], 0)], rows, ctx).rows[0];
    expect(row.realism).toBeNull();
    expect(row.needed).toBeNull();
  });

  it("works out the semester GPA gained by one letter up", () => {
    // B- (2.67) and A (4.00), 3 credits each: 3.335 -> 3.34. B- to B adds 0.33 * 3/6 = about 0.17.
    const row = focusRanking(
      [equalItems("a", [60, 80, 90, 90, 90], 2), equalItems("b", [100, 100, 100, 100, 100], 2)],
      rows,
      ctx,
    ).rows.find((r) => r.code === "A")!;
    expect(row.gain!).toBeCloseTo(0.17, 1);
  });

  it("lists Within reach first, then by GPA gain, and puts Safe last", () => {
    const ranked = focusRanking(
      [
        equalItems("safe", [100, 100, 100, 100, 100], 2),
        equalItems("hard", [90, 90, 90, 50, 70], 2),
        equalItems("easy", [60, 80, 90, 90, 90], 2),
      ],
      rows,
      ctx,
    ).rows.map((r) => r.code);
    expect(ranked).toEqual(["EASY", "HARD", "SAFE"]);
  });

  it("leaves out Pass / Fail courses and courses with nothing graded", () => {
    const codes = focusRanking(buildSemester(), rows, ctx).rows.map((r) => r.code);
    expect(codes).not.toContain("SEM 100");
    expect(codes).not.toContain("NEW 101");
    expect(codes).toContain("ECON 101");
  });

  it("is empty with no courses", () => {
    expect(focusRanking(buildEmptySemester(), rows, ctx)).toEqual({ rows: [], takeaway: null, sample: 0 });
  });
});

describe("safetyNets", () => {
  it("says which score is dropped and what that means for the next one", () => {
    const result = safetyNets(buildSemester(), ctx);
    expect(result.nets).toHaveLength(1);
    const net = result.nets[0];
    expect(net.code).toBe("ECON 101");
    expect(net.dropped).toEqual([{ title: "Quiz 2", percent: 61 }]);
    expect(net.next).toEqual({ title: "Quiz 5" });
    expect(net.message).toBe(
      "Quiz 2 (61%) is being dropped. On Quiz 5, a score below 61% counts the same as 61%, because your lowest is dropped either way.",
    );
  });

  it("says the drop is locked in when no work is left in the category", () => {
    const done = course("d", "DONE", "#000", {
      credits: 3,
      categories: [{ name: "Quizzes", weight: 100, dropLowest: 1 }],
      items: [50, 90, 95, 92, 88].map((percent, i): ItemSpec => ({
        title: `Quiz ${i + 1}`,
        category: "Quizzes",
        percent,
        week: i + 1,
      })),
    });
    const net = safetyNets([done], ctx).nets[0];
    expect(net.next).toBeNull();
    expect(net.message).toBe("Quiz 1 (50%) is being dropped, and no Quizzes work is left, so that stays locked in.");
  });

  it("finds nothing without a drop rule", () => {
    expect(safetyNets([equalItems("a", [90, 90, 90, 90, 90], 1)], ctx)).toEqual({
      nets: [],
      takeaway: null,
      sample: 0,
    });
    expect(safetyNets(buildEmptySemester(), ctx).nets).toEqual([]);
  });
});

describe("gpaSensitivity", () => {
  const sem = [equalItems("a", [85, 85, 85, 85, 85], 0), equalItems("b", [100, 100, 100, 100, 100], 0)];
  const result = gpaSensitivity(sem, rows, ctx);
  const row = (code: string) => result.rows.find((r) => r.code === code)!;

  it("shows the semester GPA with each course one letter lower or higher", () => {
    expect(result.gpa).toBe(3.5); // B (3.00) and A (4.00), equal credits
    expect(row("A").lower!.letter).toBe("B-");
    expect(row("A").lower!.gpa).toBeCloseTo(3.335, 1);
    expect(row("A").higher!.letter).toBe("B+");
    expect(row("A").higher!.gpa).toBeCloseTo(3.665, 1);
    expect(row("A").higher!.delta).toBeCloseTo(0.17);
  });

  it("has no step above the top letter", () => {
    expect(row("B").higher).toBeNull();
    expect(row("B").lower!.letter).toBe("A-");
  });

  it("leaves out courses the GPA leaves out", () => {
    const codes = gpaSensitivity(buildSemester(), rows, ctx).rows.map((r) => r.code);
    expect(codes).not.toContain("SEM 100");
    expect(codes).not.toContain("NEW 101");
  });

  it("has nothing without a counted course", () => {
    expect(gpaSensitivity(buildEmptySemester(), rows, ctx)).toEqual({ gpa: null, rows: [], takeaway: null, sample: 0 });
  });
});

describe("gpaPath", () => {
  const base = { gpa: 3.2, credits: 60, qualityPoints: 192 };

  it("works out the term GPA needed to reach a target", () => {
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
    expect(cumulativeBase([], rows, null)).toEqual({ gpa: null, credits: 0, qualityPoints: 0 });
  });
});
