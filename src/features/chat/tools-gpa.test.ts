import { describe, expect, it } from "vitest";
import { gpaRange, projectSemester } from "@/features/progress/lib/gpa-range";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { currentGrade } from "@/shared/grades";
import { at, buildSemester, FIXTURE_TIME_ZONE } from "@/shared/stats/test-fixtures";
import { runTool, TOOLS, type ToolContext } from "./lib/tools";

const courses = buildSemester();
const ctx: ToolContext = { now: at(8), timeZone: FIXTURE_TIME_ZONE, scaleRows: DEFAULT_SCALE_ROWS };
const withDrops = courses.find((c) => c.input.categories.some((k) => k.dropLowest > 0))!;

describe("the GPA, drop and due-date tools", () => {
  it("are declared alongside the three grade tools", () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      "course_status",
      "required_average",
      "what_if",
      "gpa_what_if",
      "drop_effect",
      "next_due",
      "semester_projection",
    ]);
  });

  it("semester_projection quotes the same range the GPA page draws", () => {
    const range = gpaRange(projectSemester(courses, DEFAULT_SCALE_ROWS))!;
    const out = runTool("semester_projection", {}, courses, ctx);
    expect(out).toContain(`low ${range.low.toFixed(2)}`);
    expect(out).toContain(`likely ${range.likely.toFixed(2)}`);
    expect(out).toContain(`high ${range.high.toFixed(2)}`);
    expect(runTool("semester_projection", {}, [], ctx)).toContain("No course has credits");
  });

  it("gpa_what_if changes only the course asked about, and refuses a letter that isn't on the scale", () => {
    const a = runTool("gpa_what_if", { letters: [{ course: withDrops.code, letter: "A" }] }, courses, ctx);
    const f = runTool("gpa_what_if", { letters: [{ course: withDrops.code, letter: "F" }] }, courses, ctx);
    const gpaOf = (t: string) => Number(/: (\d\.\d\d), against/.exec(t)![1]);
    expect(gpaOf(a)).toBeGreaterThan(gpaOf(f));
    expect(a).toContain(`${withDrops.code} at A`);
    expect(runTool("gpa_what_if", { letters: [{ course: withDrops.code, letter: "Z" }] }, courses, ctx)).toContain(
      "Nothing to calculate",
    );
    expect(runTool("gpa_what_if", { letters: [] }, courses, ctx)).toContain("Nothing to calculate");
  });

  it("drop_effect names the rule, the dropped items and what the drops add", () => {
    const out = runTool("drop_effect", { course: withDrops.code }, courses, ctx);
    const rule = withDrops.input.categories.find((k) => k.dropLowest > 0)!;
    expect(out).toContain(`${rule.name} drops its lowest ${rule.dropLowest}`);
    expect(out).toContain(`${currentGrade(withDrops.input).percent!.toFixed(2)}% with the drops`);
    const plain = courses.find((c) => c.input.categories.every((k) => k.dropLowest === 0));
    if (plain) expect(runTool("drop_effect", { course: plain.code }, courses, ctx)).toContain("no category drops");
  });

  it("next_due lists upcoming ungraded work soonest first, and respects the course and the count", () => {
    const out = runTool("next_due", { count: 3 }, courses, ctx);
    expect(out.startsWith("Next due: ")).toBe(true);
    expect(out.split("; ").length).toBeLessThanOrEqual(3);
    const mine = runTool("next_due", { course: withDrops.code }, courses, ctx);
    for (const other of courses.filter((c) => c.id !== withDrops.id)) expect(mine).not.toContain(`${other.code} `);
    expect(runTool("next_due", {}, courses, { ...ctx, now: new Date("2030-01-01T00:00:00Z") })).toContain(
      "Nothing with a due date",
    );
    expect(runTool("next_due", { course: "ZZZ 999" }, courses, ctx)).toContain("No course matches");
  });
});
