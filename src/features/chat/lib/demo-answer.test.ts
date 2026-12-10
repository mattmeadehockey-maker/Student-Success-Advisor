import { describe, expect, it } from "vitest";
import { demoAnswer } from "./demo-answer";

const brief = { courses: [], now: new Date("2026-12-10T12:00:00Z"), timeZone: "America/New_York", scaleRows: [] };

describe("demoAnswer", () => {
  it("always answers, and says it is a sample", () => {
    for (const q of [
      "What do I need on the CHEM 201 Final to get a B+?",
      "What should I work on first this week?",
      "How is my GPA looking?",
      "hello",
    ])
      expect(demoAnswer(q, brief)).toContain("sample answer");
  });
});
