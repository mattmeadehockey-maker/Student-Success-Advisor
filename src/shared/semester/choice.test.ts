import { describe, expect, it } from "vitest";
import { allowsAllSemesters, isSemesterAware, semesterChoice, semesterQuery, singleSemesterId } from "./choice";

describe("semesterChoice", () => {
  it("takes the semester from the address first", () => {
    expect(semesterChoice({ semester: "fall-26" }, "spring-26")).toEqual({ semesterId: "fall-26", all: false });
  });

  it("takes All semesters from the address over a semester anywhere", () => {
    expect(semesterChoice({ scope: "all", semester: "fall-26" }, "spring-26")).toEqual({
      semesterId: undefined,
      all: true,
    });
  });

  it("falls back to the cookie when the address has none", () => {
    expect(semesterChoice({}, "spring-26")).toEqual({ semesterId: "spring-26", all: false });
    expect(semesterChoice({}, "all")).toEqual({ semesterId: undefined, all: true });
  });

  it("means the default semester with neither", () => {
    expect(semesterChoice({}, undefined)).toEqual({ semesterId: undefined, all: false });
  });

  it("ignores malformed values and uses the next source", () => {
    expect(semesterChoice({ semester: "../etc" }, "spring-26")).toEqual({ semesterId: "spring-26", all: false });
    expect(semesterChoice({ semester: "x".repeat(65) }, undefined)).toEqual({ semesterId: undefined, all: false });
    expect(semesterChoice({}, "a b")).toEqual({ semesterId: undefined, all: false });
  });

  it("uses the first of repeated values", () => {
    expect(semesterChoice({ semester: ["a1", "b2"] }, undefined)).toEqual({ semesterId: "a1", all: false });
  });
});

describe("semesterQuery", () => {
  it("writes the choice for a link", () => {
    expect(semesterQuery({ all: true })).toBe("scope=all");
    expect(semesterQuery({ semesterId: "fall-26" })).toBe("semester=fall-26");
    expect(semesterQuery({ semesterId: null })).toBe("");
  });

  it("round-trips through semesterChoice", () => {
    const q = new URLSearchParams(semesterQuery({ semesterId: "fall_26-b" }));
    expect(semesterChoice(Object.fromEntries(q.entries()), undefined)).toEqual({
      semesterId: "fall_26-b",
      all: false,
    });
  });
});

describe("which pages", () => {
  it("knows the semester-aware pages", () => {
    for (const p of ["/", "/planner", "/planner/insights"]) {
      expect(isSemesterAware(p)).toBe(true);
    }
    for (const p of [
      "/courses",
      "/courses/abc",
      "/settings",
      "/plannerx",
      "/transcript",
      "/planner/calendar",
      "/planner/plan",
      "/data",
      "/insights",
      "/journal",
    ]) {
      expect(isSemesterAware(p)).toBe(false);
    }
  });

  it("offers All semesters on Insights only", () => {
    expect(allowsAllSemesters("/planner/insights")).toBe(true);
    expect(allowsAllSemesters("/planner/plan")).toBe(false);
    expect(allowsAllSemesters("/planner")).toBe(false);
    expect(allowsAllSemesters("/")).toBe(false);
  });

  it("turns All semesters into the default on one-semester pages", () => {
    expect(singleSemesterId({ semesterId: undefined, all: true })).toBeUndefined();
    expect(singleSemesterId({ semesterId: "s1", all: false })).toBe("s1");
  });
});
