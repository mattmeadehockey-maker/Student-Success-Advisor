import { describe, expect, it } from "vitest";
import { unbackedNumbers } from "./number-check";

const SHEET = "CHEM 201: current 87.4%, goal A (93%). Final exam worth 30% on 2026-12-15. Needs 96.2% on the final.";

describe("unbackedNumbers", () => {
  it("lets through numbers that are in the evidence, however they are written", () => {
    const answer = "You are at **87.4%** in CHEM 201. For an A you need about 96% on the final (96.2%), worth 30%.";
    expect(unbackedNumbers(answer, [SHEET])).toEqual([]);
  });

  it("flags a grade that isn't in the data", () => {
    expect(unbackedNumbers("You are at 91.7% right now and need 84% on the final.", [SHEET])).toEqual(["91.7%", "84%"]);
  });

  it("allows dates, course codes, list numbers, small counts and years", () => {
    const answer =
      "1. Review chapters 3 and 4 for CHEM 201 before Dec 12, 2026.\n2. Study at 3:30 pm on 12/11.\nTwo exams, 5 quizzes.";
    expect(unbackedNumbers(answer, [SHEET])).toEqual([]);
  });

  it("accepts a sum, a difference or 100 minus a figure from the data", () => {
    // 87.4 + 5 isn't needed: 96.2 - 87.4 = 8.8, and 100 - 87.4 = 12.6
    expect(unbackedNumbers("That's a gap of 8.8 points; 12.6% of the grade is left.", [SHEET])).toEqual([]);
  });

  it("accepts a derived figure the model rounded", () => {
    expect(unbackedNumbers("About 13% of the grade is still open.", [SHEET])).toEqual([]);
  });

  it("counts numbers the student said or a tool returned", () => {
    expect(unbackedNumbers("If you get 72% on the next quiz...", ["what if I get 72% on the quiz?", SHEET])).toEqual(
      [],
    );
  });

  it("ignores hidden markers and citations, and reports each number once", () => {
    const answer =
      "Your quiz average is 78.9% [1] [[src:S1]] and 78.9% again, plus [[do:task|CHEM 201|Study|2026-12-12|90]].";
    expect(unbackedNumbers(answer, [SHEET])).toEqual(["78.9%"]);
  });

  it("returns nothing for an answer with no numbers, and caps the list", () => {
    expect(unbackedNumbers("Focus on the final exam first.", [SHEET])).toEqual([]);
    expect(unbackedNumbers("11.1 22.2 33.3 44.4 55.5 66.6 77.7", ["nothing"])).toHaveLength(5);
  });

  it("does not flag written-out dates like 'March 14' or '14 March'", () => {
    expect(unbackedNumbers("The final is on March 14 and the paper is due 21 March.", [SHEET])).toEqual([]);
    expect(unbackedNumbers("Office hours moved to Sept. 23rd.", [SHEET])).toEqual([]);
  });

  it("accepts a derived percentage rounded to the decimals the answer wrote", () => {
    // 87.4 + 5.23 = 92.63, written as 92.6%
    expect(unbackedNumbers("You would land at 92.6%.", ["Current 87.4%. Quiz worth 5.23%."])).toEqual([]);
    expect(unbackedNumbers("You would land at 93%.", ["Current 87.4%. Quiz worth 5.23%."])).toEqual([]);
  });
});
