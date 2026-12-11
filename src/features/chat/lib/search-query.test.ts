import { describe, expect, it } from "vitest";
import { profileLine } from "./brief";
import { searchQueryFor } from "./search-query";

const history = [
  { role: "user" as const, content: "What's the late policy in ACC 2002?" },
  { role: "assistant" as const, content: "Late work loses 10% a day. [[src:S1]]" },
];

describe("searchQueryFor", () => {
  it("searches a full question as it is, without calling Gemini", async () => {
    let called = false;
    const q = "Can I take Financial Accounting pass/fail as a sophomore?";
    expect(
      await searchQueryFor(q, history, async () => {
        called = true;
        return null;
      }),
    ).toBe(q);
    expect(called).toBe(false);
  });

  it("rewrites a short follow-up using the conversation", async () => {
    let seen = "";
    const q = await searchQueryFor("and for quizzes?", history, async (_system, user) => {
      seen = user;
      return JSON.stringify({ query: "ACC 2002 late policy for quizzes" });
    });
    expect(seen).toContain("late policy in ACC 2002");
    expect(seen).not.toContain("[[src:");
    expect(q).toBe("ACC 2002 late policy for quizzes and for quizzes?");
  });

  it("falls back to the question before it when the rewrite fails", async () => {
    const fallback = "and for quizzes? What's the late policy in ACC 2002?";
    expect(await searchQueryFor("and for quizzes?", history, async () => "not json")).toBe(fallback);
    expect(
      await searchQueryFor("and for quizzes?", history, async () => {
        throw new Error("down");
      }),
    ).toBe(fallback);
    expect(await searchQueryFor("and for quizzes?", history, null)).toBe(fallback);
  });

  it("leaves a first short question alone", async () => {
    expect(await searchQueryFor("late policy?", [], async () => "{}")).toBe("late policy?");
  });
});

describe("profileLine", () => {
  it("says only what the student told us", () => {
    expect(profileLine(null)).toBeNull();
    expect(
      profileLine({ school: null, major: null, classYear: null, expectedGraduation: null, creditsRequired: null }),
    ).toBeNull();
    expect(
      profileLine({
        school: "Babson College",
        major: "Finance",
        classYear: "sophomore",
        expectedGraduation: null,
        creditsRequired: 128,
      }),
    ).toBe(
      "About the student: studies at Babson College; major or concentration: Finance; year: sophomore; degree needs 128 credits.",
    );
  });
});
