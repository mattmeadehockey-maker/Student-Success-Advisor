import { describe, expect, it } from "vitest";
import { courseStep, nextStep, setupSteps } from "./setup";

const none = { timezoneSet: false, canvasConnected: false, geminiKeySet: false, syllabusCount: 0 };

describe("setupSteps", () => {
  it("lists the steps in order", () => {
    expect(setupSteps(none).map((s) => s.key)).toEqual(["timezone", "canvas", "found", "syllabus"]);
  });

  it("marks each step from what the student has done", () => {
    const steps = setupSteps({ timezoneSet: true, canvasConnected: false, geminiKeySet: true, syllabusCount: 2 });
    expect(steps.map((s) => s.done)).toEqual([true, false, true, true]);
    expect(setupSteps({ ...none, foundCount: 3 }).find((s) => s.key === "found")!.done).toBe(false);
  });

  it("sends someone without a Gemini key to add one before uploading", () => {
    const upload = (geminiKeySet: boolean) =>
      setupSteps({ ...none, geminiKeySet }).find((s) => s.key === "syllabus")!.href;
    expect(upload(false)).toBe("/settings/ai");
    expect(upload(true)).toBe("/settings/uploads");
  });

  it("points at the first step still to do", () => {
    expect(nextStep(setupSteps(none))?.key).toBe("timezone");
    expect(nextStep(setupSteps({ ...none, timezoneSet: true }))?.key).toBe("canvas");
    expect(
      nextStep(setupSteps({ timezoneSet: true, canvasConnected: true, geminiKeySet: true, syllabusCount: 1 })),
    ).toBeNull();
  });
});

describe("courseStep", () => {
  const steps = (o: Partial<typeof none>) => setupSteps({ ...none, ...o });
  it("offers the course site first, then the syllabus, never the time zone", () => {
    expect(courseStep(steps({}))?.key).toBe("canvas");
    expect(courseStep(steps({ canvasConnected: true }))?.key).toBe("syllabus");
    expect(courseStep(steps({ timezoneSet: true }))?.key).toBe("canvas");
  });

  it("falls back to the syllabus once both are done, and points at the key step when there is no Gemini key", () => {
    expect(courseStep(steps({ canvasConnected: true, geminiKeySet: true, syllabusCount: 2 }))?.key).toBe("syllabus");
    expect(courseStep(steps({ canvasConnected: true }))?.href).toBe("/settings/ai");
  });
});
