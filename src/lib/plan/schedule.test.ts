import { describe, expect, it } from "vitest";
import { schedule, splitStep, type ScheduleItem } from "./schedule";
import { effectiveHours, isBigItem, isPlannable, normalizeSteps, templateSteps } from "./subtasks";

const TODAY = "2026-12-02"; // Wednesday

const item = (over: Partial<ScheduleItem> & Pick<ScheduleItem, "assignmentId">): ScheduleItem => ({
  courseId: "c",
  dueDay: "2026-12-09",
  priority: 0.5,
  big: false,
  steps: [{ key: "do", title: "Do it", daysBefore: 1, minutes: 60 }],
  ...over,
});

const byKey = (r: ReturnType<typeof schedule>) =>
  Object.fromEntries(r.tasks.map((t) => [`${t.assignmentId}:${t.planStep}`, t.day]));

describe("sizing and templates", () => {
  it("calls items big by hours or grade share", () => {
    expect(isBigItem({ title: "Homework 3", estimatedHours: 2, shareOfFinal: 3 })).toBe(false);
    expect(isBigItem({ title: "Homework 3", estimatedHours: 3.5, shareOfFinal: 3 })).toBe(true);
    expect(isBigItem({ title: "Quiz 4", estimatedHours: 1, shareOfFinal: 10 })).toBe(true);
    // No estimate: exams default to 5h (8h for a final), so they're big.
    expect(effectiveHours({ title: "Midterm 2", estimatedHours: null, shareOfFinal: 5 })).toBe(5);
    expect(effectiveHours({ title: "Final Exam", estimatedHours: null, shareOfFinal: 5 })).toBe(8);
    expect(isBigItem({ title: "Reading response", estimatedHours: null, shareOfFinal: 2 })).toBe(false);
  });

  it("builds exam, writing and generic templates with minutes from the estimate", () => {
    expect(templateSteps({ title: "Exam 3", estimatedHours: 6, shareOfFinal: 13 })).toEqual([
      { key: "t0", title: "Review notes", daysBefore: 5, minutes: 110 }, // 108 → nearest 5
      { key: "t1", title: "Practice problems", daysBefore: 3, minutes: 145 },
      { key: "t2", title: "Practice exam", daysBefore: 1, minutes: 110 },
    ]);
    expect(
      templateSteps({ title: "Essay 2: Decolonization", estimatedHours: null, shareOfFinal: 12 }).map((s) => [
        s.title,
        s.daysBefore,
        s.minutes,
      ]),
    ).toEqual([
      ["Outline and gather sources", 7, 70],
      ["Write a draft", 4, 180],
      ["Revise and finish", 1, 110],
    ]);
    expect(templateSteps({ title: "Lab 9", estimatedHours: null, shareOfFinal: 15 }).map((s) => s.title)).toEqual([
      "Get started",
      "Finish",
    ]);
    // "Final" in a project's name doesn't make it an exam.
    expect(templateSteps({ title: "Final Research Project", estimatedHours: 12, shareOfFinal: 20 })[0].title).toBe(
      "Outline and gather sources",
    );
    expect(templateSteps({ title: "Homework 14", estimatedHours: 0.5, shareOfFinal: 1 })).toEqual([
      { key: "do", title: "Homework 14", daysBefore: 1, minutes: 30 },
    ]);
  });

  it("skips items that aren't study work", () => {
    expect(isPlannable({ title: "Participation", estimatedHours: null })).toBe(false);
    expect(isPlannable({ title: "Attendance (weeks 1-15)", estimatedHours: null })).toBe(false);
    expect(isPlannable({ title: "Reading quiz", estimatedHours: 0 })).toBe(false);
    expect(isPlannable({ title: "Reading quiz", estimatedHours: null })).toBe(true);
  });

  it("cleans Claude's steps", () => {
    expect(
      normalizeSteps([
        { title: "  Practice   exam ", daysBeforeDue: 1, minutes: 92 },
        { title: "Re-read ch. 13–15", daysBeforeDue: 40, minutes: 5 },
        { title: "", daysBeforeDue: 2, minutes: 60 },
      ]),
    ).toEqual([
      { key: "c0", title: "Re-read ch. 13–15", daysBefore: 14, minutes: 15 },
      { key: "c1", title: "Practice exam", daysBefore: 1, minutes: 90 },
    ]);
    expect(normalizeSteps([])).toBeNull();
  });
});

describe("schedule", () => {
  it("places steps backward from the due date", () => {
    const exam = item({
      assignmentId: "x",
      big: true,
      dueDay: "2026-12-10",
      steps: templateSteps({ title: "Exam", estimatedHours: 3, shareOfFinal: 20 }),
    });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [exam] });
    expect(byKey(r)).toEqual({ "x:t0": "2026-12-05", "x:t1": "2026-12-07", "x:t2": "2026-12-09" });
    expect(r.days.every((d) => !d.overCap)).toBe(true);
  });

  it("compresses steps toward today when the item is close, keeping their order", () => {
    const exam = item({
      assignmentId: "x",
      big: true,
      dueDay: "2026-12-04",
      steps: templateSteps({ title: "Exam", estimatedHours: 3, shareOfFinal: 20 }),
    });
    const r = schedule({ today: TODAY, capMinutes: 600, items: [exam] });
    // D-5 and D-3 clamp to today; D-1 is Thursday.
    expect(byKey(r)).toEqual({ "x:t0": TODAY, "x:t1": TODAY, "x:t2": "2026-12-03" });
  });

  it("rolls lower-priority work forward when a day is full", () => {
    const a = item({
      assignmentId: "a",
      priority: 0.9,
      dueDay: "2026-12-04",
      steps: [{ key: "do", title: "A", daysBefore: 2, minutes: 120 }],
    });
    const b = item({
      assignmentId: "b",
      priority: 0.5,
      dueDay: "2026-12-08",
      steps: [{ key: "do", title: "B", daysBefore: 6, minutes: 90 }],
    });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [a, b] });
    expect(byKey(r)).toEqual({ "a:do": TODAY, "b:do": "2026-12-03" });
    expect(r.days).toEqual([
      { day: TODAY, minutes: 120, overCap: false },
      { day: "2026-12-03", minutes: 90, overCap: false },
    ]);
  });

  it("fills leftover room with smaller work instead of leaving it empty", () => {
    const big = item({
      assignmentId: "big",
      priority: 0.9,
      dueDay: "2026-12-12",
      steps: [{ key: "do", title: "Big", daysBefore: 10, minutes: 150 }],
    });
    const huge = item({
      assignmentId: "huge",
      priority: 0.8,
      dueDay: "2026-12-12",
      steps: [{ key: "do", title: "Huge", daysBefore: 10, minutes: 120 }],
    });
    const small = item({
      assignmentId: "small",
      priority: 0.1,
      dueDay: "2026-12-12",
      steps: [{ key: "do", title: "Small", daysBefore: 10, minutes: 30 }],
    });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [big, huge, small] });
    expect(byKey(r)).toEqual({ "big:do": TODAY, "small:do": TODAY, "huge:do": "2026-12-03" });
  });

  it("never rolls past the deadline: places it anyway and flags the day", () => {
    const a = item({
      assignmentId: "a",
      priority: 0.9,
      dueDay: "2026-12-03",
      steps: [{ key: "do", title: "A", daysBefore: 1, minutes: 150 }],
    });
    const b = item({
      assignmentId: "b",
      priority: 0.2,
      dueDay: "2026-12-03",
      steps: [{ key: "do", title: "B", daysBefore: 1, minutes: 60 }],
    });
    // Small items may also use the due day itself, so B rolls to Thursday…
    expect(byKey(schedule({ today: TODAY, capMinutes: 180, items: [a, b] }))).toEqual({
      "a:do": TODAY,
      "b:do": "2026-12-03",
    });
    // …but a big item's steps must finish the day before, so B takes today and A moves instead.
    const bigB = { ...b, big: true };
    expect(byKey(schedule({ today: TODAY, capMinutes: 180, items: [a, bigB] }))).toEqual({
      "a:do": "2026-12-03",
      "b:do": TODAY,
    });
    // When both must be today, both go there and the day is over cap.
    const r = schedule({ today: TODAY, capMinutes: 180, items: [{ ...a, big: true }, bigB] });
    expect(byKey(r)).toEqual({ "a:do": TODAY, "b:do": TODAY });
    expect(r.days[0]).toEqual({ day: TODAY, minutes: 210, overCap: true });
  });

  it("counts minutes already on a day and splits a step longer than the cap", () => {
    const a = item({
      assignmentId: "a",
      dueDay: "2026-12-09",
      steps: [{ key: "do", title: "A", daysBefore: 7, minutes: 60 }],
    });
    const huge = item({
      assignmentId: "h",
      priority: 0.1,
      dueDay: "2026-12-09",
      steps: [{ key: "do", title: "H", daysBefore: 7, minutes: 240 }],
    });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [a, huge], fixedMinutes: new Map([[TODAY, 150]]) });
    // Today has 30 min left: nothing fits. Thursday: A, then part 1 of H; part 2 rolls to Friday.
    expect(byKey(r)).toEqual({ "a:do": "2026-12-03", "h:do.1": "2026-12-03", "h:do.2": "2026-12-04" });
    expect(r.tasks.find((t) => t.planStep === "do.2")?.title).toBe("H (2 of 2)");
    expect(r.days.every((d) => !d.overCap)).toBe(true);
  });

  it("starts an item earlier rather than overflowing its deadline day", () => {
    const step = (title: string) => [{ key: "t0", title, daysBefore: 1, minutes: 120 }];
    const a = item({ assignmentId: "a", big: true, priority: 0.9, dueDay: "2026-12-09", steps: step("A") });
    const b = item({ assignmentId: "b", big: true, priority: 0.5, dueDay: "2026-12-09", steps: step("B") });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [a, b] });
    // Both want Tuesday 12-08; B (lower priority) would be forced over, so it starts a day earlier.
    expect(byKey(r)).toEqual({ "a:t0": "2026-12-08", "b:t0": "2026-12-07" });
    expect(r.days.every((d) => !d.overCap)).toBe(true);
  });

  it("numbers new parts after the ones already done", () => {
    expect(splitStep({ key: "t1", title: "Draft", daysBefore: 4, minutes: 250 }, 120)).toEqual([
      { key: "t1.1", title: "Draft (1 of 3)", daysBefore: 4, minutes: 80 },
      { key: "t1.2", title: "Draft (2 of 3)", daysBefore: 4, minutes: 80 },
      { key: "t1.3", title: "Draft (3 of 3)", daysBefore: 4, minutes: 90 },
    ]);
    expect(splitStep({ key: "t1", title: "Draft", daysBefore: 4, minutes: 90, partsDone: 2 }, 120)).toEqual([
      { key: "t1.3", title: "Draft (3 of 3)", daysBefore: 4, minutes: 90 },
    ]);
    expect(splitStep({ key: "do", title: "HW", daysBefore: 1, minutes: 60 }, 180)).toEqual([
      { key: "do", title: "HW", daysBefore: 1, minutes: 60 },
    ]);
  });

  it("keeps a later step after an earlier one that rolled forward", () => {
    const busy = item({
      assignmentId: "busy",
      priority: 0.99,
      dueDay: "2026-12-04",
      steps: [{ key: "do", title: "Busy", daysBefore: 2, minutes: 180 }],
    });
    const exam = item({
      assignmentId: "x",
      big: true,
      priority: 0.5,
      dueDay: "2026-12-06",
      steps: [
        { key: "t0", title: "Review", daysBefore: 4, minutes: 60 },
        { key: "t1", title: "Practice", daysBefore: 3, minutes: 60 },
      ],
    });
    const r = schedule({ today: TODAY, capMinutes: 180, items: [busy, exam] });
    // Today is full, so Review rolls to Thursday; Practice (wanted Thursday) follows it.
    expect(byKey(r)).toEqual({ "busy:do": TODAY, "x:t0": "2026-12-03", "x:t1": "2026-12-03" });
  });
});
