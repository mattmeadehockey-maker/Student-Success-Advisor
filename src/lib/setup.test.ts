import { describe, expect, it } from "vitest";
import { nextStep, setupSteps } from "./setup";

const none = { timezoneSet: false, canvasConnected: false, claudeKeySet: false, syllabusCount: 0 };

describe("setupSteps", () => {
  it("lists the four steps in order", () => {
    expect(setupSteps(none).map((s) => s.key)).toEqual(["timezone", "canvas", "claude", "syllabus"]);
  });

  it("marks each step from what the student has done", () => {
    const steps = setupSteps({ timezoneSet: true, canvasConnected: false, claudeKeySet: true, syllabusCount: 2 });
    expect(steps.map((s) => s.done)).toEqual([true, false, true, true]);
  });

  it("points at the first step still to do", () => {
    expect(nextStep(setupSteps(none))?.key).toBe("timezone");
    expect(nextStep(setupSteps({ ...none, timezoneSet: true }))?.key).toBe("canvas");
    expect(
      nextStep(setupSteps({ timezoneSet: true, canvasConnected: true, claudeKeySet: true, syllabusCount: 1 })),
    ).toBeNull();
  });
});
