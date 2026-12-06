import { describe, expect, it } from "vitest";
import { calendarLine } from "./calendar-line";

describe("calendarLine", () => {
  it("says so when nothing is planned or due", () => {
    expect(calendarLine([], [])).toBe("Nothing on your list today; nothing else is due this week.");
  });

  it("names today's tasks and the week's deadlines", () => {
    expect(
      calendarLine(
        ["Quiz 3 prep"],
        [
          { title: "Quiz 4", dayLabel: "Tomorrow" },
          { title: "Case: DCF", dayLabel: "Thu 19" },
        ],
      ),
    ).toBe("Today: Quiz 3 prep; due this week: Quiz 4 (Tomorrow) and Case: DCF (Thu 19).");
  });

  it("folds the rest into a count", () => {
    const line = calendarLine(
      ["A", "B", "C", "D"],
      ["w1", "w2", "w3", "w4", "w5"].map((title) => ({
        title,
        dayLabel: "Fri 4",
      })),
    );
    expect(line).toBe("Today: A, B and 2 more; due this week: w1 (Fri 4), w2 (Fri 4), w3 (Fri 4) and 2 more.");
  });

  it("leaves out parenthetical detail", () => {
    expect(calendarLine([], [{ title: "Pitchathon (prep 12/2, event 12/7)", dayLabel: "Mon 7" }])).toBe(
      "Nothing on your list today; due this week: Pitchathon (Mon 7).",
    );
  });

  it("shortens very long titles", () => {
    const line = calendarLine(["x".repeat(80)], []);
    expect(line.length).toBeLessThan(80);
    expect(line).toContain("…");
  });
});
