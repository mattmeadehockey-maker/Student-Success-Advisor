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

describe("demo handbook answer", () => {
  it("answers a policy question from a sample handbook and says it is made up", () => {
    const out = demoAnswer("Can I take a class pass/fail?", {
      courses: [],
      now: new Date(),
      timeZone: "UTC",
      scaleRows: [],
    } as never);
    expect(out).toContain("Student Handbook.pdf (sample)");
    expect(out).toContain("made-up handbook");
  });
});

describe("demo office answers", () => {
  const b = { courses: [], now: new Date(), timeZone: "UTC", scaleRows: [] } as never;
  it("answers requirements, next-term classes and add/drop before any grade math", () => {
    expect(demoAnswer("What do I still need to graduate?", b)).toContain("degree plan (sample)");
    expect(demoAnswer("Which classes should I take next semester?", b)).toContain("15 credits");
    const drop = demoAnswer("What is the add/drop deadline?", b);
    expect(drop).toContain("Student Handbook.pdf (sample)");
    expect(drop).toContain("[[do:advisor|dropping a class]]");
  });
  it("still routes pass/fail to the handbook answer", () => {
    expect(demoAnswer("Can I take a class pass/fail?", b)).toContain("pass/fail");
  });
});
