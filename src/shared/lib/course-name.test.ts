import { describe, expect, it } from "vitest";
import {
  canvasNameParts,
  checkDisplayName,
  cleanDisplayName,
  courseFullName,
  courseLabel,
  DISPLAY_NAME_MAX,
  matchesCourseQuery,
  officialHint,
  officialLine,
} from "./course-name";

const fin = { code: "FIN 3520", name: "2026Fall-FIN3520-01" };

describe("courseLabel", () => {
  it("uses the display name when one is set", () => {
    expect(courseLabel({ ...fin, displayName: "Security Valuation" })).toBe("Security Valuation");
  });
  it("falls back to the official code when the display name is missing, empty or only spaces", () => {
    expect(courseLabel({ ...fin, displayName: null })).toBe("FIN 3520");
    expect(courseLabel({ ...fin })).toBe("FIN 3520");
    expect(courseLabel({ ...fin, displayName: "" })).toBe("FIN 3520");
    expect(courseLabel({ ...fin, displayName: "   \t " })).toBe("FIN 3520");
  });
  it("trims the name", () => {
    expect(courseLabel({ ...fin, displayName: "  Security   Valuation " })).toBe("Security Valuation");
  });
});

describe("officialHint", () => {
  it("gives the official code only when a display name hides it", () => {
    expect(officialHint({ ...fin, displayName: "Security Valuation" })).toBe("FIN 3520");
    expect(officialHint({ ...fin, displayName: "  " })).toBeNull();
    expect(officialHint({ ...fin, displayName: null })).toBeNull();
  });
});

describe("checkDisplayName", () => {
  it("accepts a normal name, trimmed", () => {
    expect(checkDisplayName("  Security Valuation ")).toEqual({ ok: true, value: "Security Valuation" });
  });
  it("treats empty and whitespace-only as clearing the name", () => {
    expect(checkDisplayName("")).toEqual({ ok: true, value: null });
    expect(checkDisplayName("   ")).toEqual({ ok: true, value: null });
  });
  it("accepts exactly the longest length and rejects one more", () => {
    expect(checkDisplayName("a".repeat(DISPLAY_NAME_MAX))).toEqual({ ok: true, value: "a".repeat(DISPLAY_NAME_MAX) });
    const tooLong = checkDisplayName("a".repeat(DISPLAY_NAME_MAX + 1));
    expect(tooLong.ok).toBe(false);
  });
  it("does not count spaces around the name toward the limit", () => {
    expect(checkDisplayName(` ${"a".repeat(DISPLAY_NAME_MAX)} `).ok).toBe(true);
  });
  it("rejects something that is not text", () => {
    expect(checkDisplayName(null).ok).toBe(false);
    expect(checkDisplayName(42).ok).toBe(false);
  });
  it("cleanDisplayName agrees", () => {
    expect(cleanDisplayName(undefined)).toBeNull();
  });
});

describe("matchesCourseQuery", () => {
  const course = { ...fin, displayName: "Security Valuation" };
  it("matches the display name, the code and the official name, ignoring case", () => {
    expect(matchesCourseQuery(course, "security")).toBe(true);
    expect(matchesCourseQuery(course, "fin 35")).toBe(true);
    expect(matchesCourseQuery(course, "2026fall")).toBe(true);
    expect(matchesCourseQuery(course, "MKT")).toBe(false);
  });
  it("matches everything for an empty search", () => {
    expect(matchesCourseQuery(course, "  ")).toBe(true);
  });
});

describe("officialLine", () => {
  it("shows the official code beside a display name, and the Canvas name otherwise", () => {
    expect(officialLine({ ...fin, displayName: "Security Valuation" })).toBe("FIN 3520");
    expect(officialLine({ ...fin, displayName: "Security Valuation", officialCode: "FIN 3520" })).toBe("FIN 3520");
    expect(officialLine({ ...fin, displayName: "  " })).toBeNull();
    expect(officialLine({ ...fin })).toBeNull();
    expect(officialLine({ code: "FIN 3520", name: "Security Valuation" })).toBe("Security Valuation");
  });
});

describe("canvasNameParts", () => {
  it("reads a section code into term, code and section", () => {
    expect(canvasNameParts("2026Fall-AQM2000-02")).toEqual({
      term: "Fall 2026",
      code: "AQM 2000",
      section: "Section 02",
    });
    expect(canvasNameParts("2027 spring FIN 3520")).toEqual({ term: "Spring 2027", code: "FIN 3520", section: null });
  });
  it("leaves real titles alone", () => {
    expect(canvasNameParts("Applied Quantitative Methods")).toBeNull();
    expect(canvasNameParts(null)).toBeNull();
  });
});

describe("courseFullName", () => {
  it("prefers the display name, else the official name", () => {
    expect(courseFullName({ ...fin, displayName: "Security Valuation" })).toBe("Security Valuation");
    expect(courseFullName({ ...fin, displayName: "  " })).toBe("FIN 3520");
    expect(courseFullName({ ...fin })).toBe("FIN 3520");
    expect(courseFullName({ name: "Security Valuation" })).toBe("Security Valuation");
  });
});
