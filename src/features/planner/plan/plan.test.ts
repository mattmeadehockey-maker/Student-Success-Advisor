import { describe, expect, it } from "vitest";
import { isExamTitle, weekLoad } from "./load";
import { DEFAULT_HOURS, effectiveHours } from "./hours";

describe("weekLoad", () => {
  it("flags busy weeks by hours or exam count", () => {
    expect(isExamTitle("Final Exam")).toBe(true);
    expect(isExamTitle("Midterm 2")).toBe(true);
    expect(isExamTitle("Finalize outline")).toBe(false);

    expect(
      weekLoad([
        { title: "PA8", estimatedHours: 10 },
        { title: "HW", estimatedHours: 7.5 },
      ]),
    ).toEqual({
      hours: 17.5,
      exams: 0,
      busy: false,
    });
    expect(
      weekLoad([
        { title: "PA8", estimatedHours: 10 },
        { title: "Essay", estimatedHours: 8 },
      ]).busy,
    ).toBe(true);
    expect(weekLoad([{ title: "Exam 3", estimatedHours: 6 }]).busy).toBe(false); // one exam isn't enough
    expect(
      weekLoad([
        { title: "Exam 3", estimatedHours: null },
        { title: "Final Exam", estimatedHours: null },
      ]),
    ).toEqual({
      // no estimate: typical hours by kind (midterm-style exam 5 h, final 8 h)
      hours: 13,
      exams: 2,
      busy: true,
    });
  });
});

describe("effectiveHours", () => {
  const item = (title: string, estimatedHours: number | null = null, shareOfFinal = 5) => ({
    title,
    estimatedHours,
    shareOfFinal,
  });
  it("uses the item's own estimate when it has one", () => {
    expect(effectiveHours(item("Midterm Exam", 3))).toBe(3);
  });
  it("falls back to a default by kind", () => {
    expect(effectiveHours(item("Final Exam"))).toBe(DEFAULT_HOURS.finalExam);
    expect(effectiveHours(item("Midterm Exam"))).toBe(DEFAULT_HOURS.exam);
    expect(effectiveHours(item("Final Research Project"))).toBe(DEFAULT_HOURS.writing);
    expect(effectiveHours(item("Homework 3"))).toBe(DEFAULT_HOURS.small);
  });
});
