import { describe, expect, it } from "vitest";
import { cardState, chipLabel } from "./labels";

describe("chipLabel", () => {
  const c = (
    type: Parameters<typeof chipLabel>[0]["type"],
    targetDate: string | null,
    timeFrame = "week" as const,
  ) => ({
    type,
    targetDate,
    timeFrame,
  });
  it("says Today for advice dated today", () => {
    expect(chipLabel(c("start-early", "2026-12-04"), "2026-12-04")).toBe("Today");
  });
  it("uses Start, By and Due by the kind of advice", () => {
    expect(chipLabel(c("start-early", "2026-12-07"), "2026-12-04")).toBe("Start Mon, Dec 7");
    expect(chipLabel(c("exam-prep", "2026-12-09", "month" as never), "2026-12-04")).toBe("Start Wed, Dec 9");
    expect(chipLabel(c("submit-early", "2026-12-08"), "2026-12-04")).toBe("By Tue, Dec 8");
    expect(chipLabel(c("dropped-score", "2026-12-08"), "2026-12-04")).toBe("Due Tue, Dec 8");
  });
  it("says Today for a date that has already passed, and has no chip for the focus course", () => {
    expect(chipLabel(c("start-early", "2026-12-01"), "2026-12-04")).toBe("Today");
    expect(chipLabel(c("focus-class", "2026-11-30", "month" as never), "2026-12-04")).toBeNull();
  });
  it("has no chip for semester advice or a missing date", () => {
    expect(chipLabel(c("push", "2026-08-31", "semester" as never), "2026-12-04")).toBeNull();
    expect(chipLabel(c("follow-up", null), "2026-12-04")).toBeNull();
  });
});

describe("cardState", () => {
  it("is open without a mark", () => expect(cardState(undefined)).toBe("open"));
  it("tells not useful, done and still-in-tasks apart", () => {
    expect(cardState({ status: "not-useful", taskId: null, taskDone: null })).toBe("not-useful");
    expect(cardState({ status: "done", taskId: null, taskDone: null })).toBe("done");
    expect(cardState({ status: "done", taskId: "t", taskDone: false })).toBe("in-tasks");
    expect(cardState({ status: "done", taskId: "t", taskDone: true })).toBe("done");
    expect(cardState({ status: "done", taskId: "t", taskDone: null })).toBe("done"); // the task was deleted
  });
});
