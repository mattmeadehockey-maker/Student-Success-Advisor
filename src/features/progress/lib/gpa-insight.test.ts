import { describe, expect, it } from "vitest";
import type { GradeScaleRow } from "@/shared/gpa";
import { closestEdge, lineStatus, scaleDomain, whatIfGpa, type LineInputs } from "./gpa-insight";

const SCALE = [
  { letter: "A", minPercent: 94 },
  { letter: "A-", minPercent: 90 },
  { letter: "B+", minPercent: 87 },
  { letter: "B", minPercent: 84 },
];
const ROWS = [
  { letter: "A", points: 4 },
  { letter: "A-", points: 3.67 },
  { letter: "B+", points: 3.33 },
  { letter: "B", points: 3 },
] as unknown as GradeScaleRow[];

describe("closestEdge", () => {
  it("names the course closest to a cutoff, above or below", () => {
    expect(
      closestEdge([
        { code: "CHEM", percent: 90.4, credits: 4, scale: SCALE },
        { code: "FIN", percent: 93.2, credits: 3, scale: SCALE },
      ]),
    ).toEqual({ code: "CHEM", side: "above", letter: "A-", gap: 0.4 });
    expect(closestEdge([{ code: "FIN", percent: 93.5, credits: 3, scale: SCALE }])).toEqual({
      code: "FIN",
      side: "below",
      letter: "A",
      gap: 0.5,
    });
  });
  it("breaks a tie by credits and skips courses with no grade or credits", () => {
    expect(
      closestEdge([
        { code: "One", percent: 91, credits: 1, scale: SCALE },
        { code: "Four", percent: 91, credits: 4, scale: SCALE },
        { code: "None", percent: null, credits: 4, scale: SCALE },
        { code: "NoCr", percent: 90, credits: null, scale: SCALE },
      ])?.code,
    ).toBe("Four");
  });
  it("names nothing when every course is comfortably inside its letter", () => {
    expect(closestEdge([{ code: "X", percent: 92, credits: 3, scale: SCALE }])).toBeNull();
  });
});

describe("lineStatus", () => {
  const base: LineInputs = {
    cumulative: 3.6,
    semester: 3.4,
    semesterHigh: 3.8,
    base: { gpa: 3.58, credits: 75, qualityPoints: 268.5 },
    creditsLeft: 45,
    top: 4,
  };
  it("is safe, close or what it takes", () => {
    expect(lineStatus({ label: "Cum", minGpa: 3.3 }, base).tone).toBe("safe");
    expect(lineStatus({ label: "Cum", minGpa: 3.55 }, base).tone).toBe("close");
    const r = lineStatus({ label: "Magna", minGpa: 3.7 }, base);
    expect(r.tone).toBe("reachable");
    expect(r.note).toMatch(/^Earn a 3\.90 over your last 45 credits\.$/);
    expect(lineStatus({ label: "Summa", minGpa: 3.95 }, base).tone).toBe("out");
  });
  it("measures semester lines against the semester", () => {
    expect(lineStatus({ label: "Dean", minGpa: 3.5, scope: "semester" }, base).tone).toBe("reachable");
    expect(lineStatus({ label: "Dean", minGpa: 3.9, scope: "semester" }, base).tone).toBe("out");
    expect(lineStatus({ label: "Dean", minGpa: 3.3, scope: "semester" }, base).tone).toBe("safe");
  });
});

describe("whatIfGpa", () => {
  it("counts each course at the letter given, on top of earlier credits", () => {
    const r = whatIfGpa(
      [
        { credits: 4, letter: "A" },
        { credits: 3, letter: "B+" },
        { credits: 2, letter: null },
      ],
      ROWS,
      { credits: 10, qualityPoints: 35 },
    );
    expect(r.semester).toBe(3.71);
    expect(r.cumulative).toBe(3.59);
  });
  it("has no semester GPA when nothing counts", () => {
    expect(whatIfGpa([], ROWS, { credits: 0, qualityPoints: 0 })).toEqual({ semester: null, cumulative: null });
  });
});

describe("scaleDomain", () => {
  it("fits around the figures, takes in nearby lines and picks round ticks", () => {
    const d = scaleDomain([3.58, 3.6, 3.56, 3.63], [3.5, 3.75, 3.3], 4);
    expect(d.lo).toBe(3.3);
    expect(d.hi).toBe(3.8);
    expect(d.ticks).toEqual([3.3, 3.4, 3.5, 3.6, 3.7, 3.8]);
  });
  it("never goes past the top of the scale", () => {
    expect(scaleDomain([3.95, 4], [], 4).hi).toBe(4);
  });
});
