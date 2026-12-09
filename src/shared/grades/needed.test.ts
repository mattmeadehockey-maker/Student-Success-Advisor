import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";
import type { CourseGradeInput } from "./types";
import { neededOnItem } from "./needed";

const item = (id: string, score: number | null, pts = 100) => ({
  id,
  categoryId: "c",
  title: id,
  pointsPossible: pts,
  score,
  status: score === null ? ("upcoming" as const) : ("graded" as const),
  neverDrop: false,
  isExtraCredit: false,
});
const course = (items: ReturnType<typeof item>[]): CourseGradeInput =>
  ({
    mode: "weighted",
    categories: [{ id: "c", name: "All", weight: 100, dropLowest: 0 }],
    items,
    scale: [...DEFAULT_GRADE_SCALE],
  }) as unknown as CourseGradeInput;

describe("neededOnItem", () => {
  it("solves for the score on the exam when the rest goes at the current pace", () => {
    // 90 so far; exam and one more item to come at 90. Finishing at 87 needs 80 on the exam: (90 + x + 90) / 3 = 87.
    const out = neededOnItem(course([item("q", 90), item("exam", null), item("last", null)]), "exam", 87);
    expect(out.kind).toBe("needs");
    expect(out.kind === "needs" && Math.round(out.percent)).toBe(81);
  });

  it("says safe when even 0% keeps the target, and out when more than 100% is needed", () => {
    expect(neededOnItem(course([item("q", 99), item("exam", null)]), "exam", 40).kind).toBe("safe");
    const out = neededOnItem(course([item("q", 50), item("exam", null), item("last", null)]), "exam", 90);
    expect(out.kind).toBe("out");
  });

  it("has no answer for an item that is already graded or unknown", () => {
    expect(neededOnItem(course([item("q", 90)]), "q", 90).kind).toBe("none");
    expect(neededOnItem(course([item("q", 90)]), "nope", 90).kind).toBe("none");
  });
});
