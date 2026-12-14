import { describe, expect, it } from "vitest";
import { currentGrade, highestReachable, remainingItems, requiredAverage, whatIf } from "@/shared/grades";
import { paceProjection } from "@/shared/grades/insights";
import { buildSemester } from "@/shared/stats/test-fixtures";
import { runTool, TOOLS } from "./lib/tools";

const courses = buildSemester();
const open = courses.find((c) => remainingItems(c.input).length > 0)!;

describe("chat tools", () => {
  it("declares the three grade calculations first", () => {
    expect(TOOLS.slice(0, 3).map((t) => t.name)).toEqual(["course_status", "required_average", "what_if"]);
  });

  it("course_status quotes the engine's current grade and best reachable letter", () => {
    const out = runTool("course_status", { course: open.code }, courses);
    expect(out).toContain(`${currentGrade(open.input).percent!.toFixed(1)}%`);
    const best = highestReachable(open.input);
    if (best.letter) expect(out).toContain(`Best reachable final: ${best.letter}`);
  });

  it("required_average matches requiredAverage for a letter", () => {
    const scale = open.input.scale ?? [];
    const row = scale.find((e) => requiredAverage(open.input, e.minPercent).status === "achievable");
    if (!row) return;
    const need = requiredAverage(open.input, row.minPercent).requiredPercent!;
    expect(runTool("required_average", { course: open.code, target: row.letter }, courses)).toContain(
      `${need.toFixed(1)}%`,
    );
    expect(runTool("required_average", { course: open.code, target: String(row.minPercent) }, courses)).toContain(
      `${need.toFixed(1)}%`,
    );
  });

  it("what_if applies a score to a matched assignment and assumes the rest at the student's pace", () => {
    const item = open.items.find((i) => i.status !== "graded" && !i.isExtraCredit)!;
    const word = item.title.split(/\s+/)[0];
    const pace = paceProjection(open.input).assumedPercent;
    const overrides: Record<string, number> = { [item.id]: 0.8 * item.pointsPossible };
    for (const other of remainingItems(open.input))
      if (other.id !== item.id && pace[other.id] !== undefined)
        overrides[other.id] = (pace[other.id] / 100) * other.pointsPossible;
    const expected = whatIf(open.input, overrides).final.percent!;
    const out = runTool("what_if", { course: open.code, scores: [{ item: word, percent: 80 }] }, courses);
    expect(out).toContain(`${expected.toFixed(1)}%`);
    if (remainingItems(open.input).length > 1) expect(out).toContain("own pace");
  });

  it("what_if with rest_percent applies it to every other remaining item", () => {
    const item = open.items.find((i) => i.status !== "graded" && !i.isExtraCredit)!;
    const word = item.title.split(/\s+/)[0];
    const overrides: Record<string, number> = {};
    for (const other of remainingItems(open.input)) overrides[other.id] = 0.9 * other.pointsPossible;
    overrides[item.id] = 0.8 * item.pointsPossible;
    const expected = whatIf(open.input, overrides).final.percent!;
    const out = runTool(
      "what_if",
      { course: open.code, scores: [{ item: word, percent: 80 }], rest_percent: 90 },
      courses,
    );
    expect(out).toContain(`${expected.toFixed(1)}%`);
    expect(out).toContain("at 90%");
  });

  it("explains instead of guessing when the course or item is unknown", () => {
    expect(runTool("course_status", { course: "ZZZ 999" }, courses)).toContain("No course matches");
    expect(
      runTool("what_if", { course: open.code, scores: [{ item: "nonexistent-thing", percent: 50 }] }, courses),
    ).toContain("nothing to calculate");
    expect(runTool("nope", { course: open.code }, courses)).toContain("Unknown tool");
    expect(runTool("required_average", { course: open.code, target: "Q" }, courses)).toContain("not a letter");
  });
});
