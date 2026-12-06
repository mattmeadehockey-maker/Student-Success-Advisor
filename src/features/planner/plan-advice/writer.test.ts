import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import type { MessagesClient } from "@/features/courses/syllabus/extract";
import {
  allowedNumbers,
  buildFacts,
  buildUserText,
  checkWriting,
  PlanWriterError,
  rejectSentence,
  SYSTEM_PROMPT,
  writeCards,
  WRITER_MAX_WORDS,
  type PlanWriting,
} from "./writer";
import type { Candidate } from "./types";

const TODAY = "2026-12-04";

function card(over: Partial<Candidate> = {}): Candidate {
  return {
    key: "start-early:SECRET-COURSE-ID:2026-12-07",
    type: "start-early",
    timeFrame: "week",
    courseId: "SECRET-COURSE-ID",
    code: "ABC 100",
    targetDate: "2026-12-07",
    itemId: "SECRET-ITEM-ID",
    group: null,
    text: "Start Report (ABC 100) by Mon, Dec 7. It's due in a busy week.",
    why: "The week it's due has about 20 hours of work, and busy weeks have cost you 12.5 pts on average.",
    focus: "start Report early",
    payoff: { points: 3, label: "Up to 12.5 pts on Report" },
    evidence: [
      { signal: "busy-weeks", label: "Busy weeks cost", value: 12.5, unit: "pts" },
      { signal: "busy-weeks", label: "Hours due that week", value: 20, unit: "hours" },
    ],
    confidence: "high",
    sample: 41,
    source: "this-semester",
    link: { href: "/statistics?tab=habits#busy-weeks", label: "Busy weeks" },
    task: null,
    score: { payoff: 3, urgency: 1, confidence: 1, total: 3 },
    ...over,
  };
}

const good = {
  ref: "c1",
  action: "Get a head start on Report for ABC 100 by Mon, Dec 7, since it lands in a busy week.",
  why: "Busy weeks have cost you 12.5 pts on average, and that week has about 20 hours due.",
};

describe("what is sent to Claude", () => {
  it("is facts only: no database ids, no keys, no notes", () => {
    const text = buildUserText([card()], TODAY, "This week, start Report early.");
    expect(text).not.toContain("SECRET");
    expect(text).not.toContain("start-early:"); // the card key
    const facts = buildFacts([card()], TODAY)[0];
    expect(Object.keys(facts).sort()).toEqual(
      [
        "course",
        "data_strength",
        "date",
        "draft_action",
        "draft_why",
        "expected_payoff",
        "facts",
        "recommendation",
        "ref",
        "time_frame",
      ].sort(),
    );
    expect(facts).toMatchObject({
      ref: "c1",
      course: "ABC 100",
      date: "Start Mon, Dec 7",
      data_strength: "Strong data · 41 grades",
    });
  });
  it("calls cards built in early-semester mode limited data, whatever the sample", () => {
    const [facts] = buildFacts([{ ...card(), early: true, source: "last-semester" }], TODAY);
    expect(facts.data_strength).toBe("Limited data");
  });
  it("describes the rules the checks enforce", () => {
    expect(SYSTEM_PROMPT).toMatch(/Never add, change, round or compute a number/);
    expect(SYSTEM_PROMPT).toMatch(/No medical/);
  });
});

describe("rejectSentence", () => {
  const allowed = allowedNumbers(card(), TODAY);
  it("allows numbers from the evidence, the template and the date chip", () => {
    expect(allowed.has(12.5) && allowed.has(20) && allowed.has(7) && allowed.has(100)).toBe(true);
    expect(allowed.has(41)).toBe(true); // the number of grades behind it
    expect(rejectSentence(good.action, allowed, "")).toBeNull();
    expect(rejectSentence("It costs you 12.50 points.", allowed, "")).toBeNull(); // same number
  });
  it("rejects a number that isn't in the evidence", () => {
    expect(rejectSentence("Busy weeks cost you 15 pts.", allowed, "")).toMatch(/not in the evidence/);
    expect(rejectSentence("Start about 3 days early.", allowed, "")).toMatch(/not in the evidence/);
  });
  it("rejects numbers written as words, unless the draft already had one", () => {
    expect(rejectSentence("Give yourself two extra days.", allowed, "Start early.")).toMatch(/word/);
    expect(rejectSentence("Give yourself two extra days.", allowed, "Start two days early.")).toBeNull();
  });
  it("rejects health advice, links and formatting, empty and long text", () => {
    expect(rejectSentence("Get more sleep before the exam.", allowed, "")).toBe("health advice");
    expect(rejectSentence("Talk to a doctor if you feel stressed.", allowed, "")).toBe("health advice");
    expect(rejectSentence("See https://example.com for tips.", allowed, "")).toBe("formatting");
    expect(rejectSentence("**Start** early.", allowed, "")).toBe("formatting");
    expect(rejectSentence("- Start early", allowed, "")).toBe("formatting");
    expect(rejectSentence("   ", allowed, "")).toBe("empty");
    expect(rejectSentence("word ".repeat(WRITER_MAX_WORDS + 1), allowed, "")).toBe("too long");
  });
});

describe("checkWriting", () => {
  const cards = [
    card(),
    card({ key: "other", text: "Review Quiz 2 (ABC 100).", why: "It's worth a quick look.", evidence: [] }),
  ];
  const writing = (over: Partial<PlanWriting> = {}): PlanWriting => ({
    focus: "This week, get a head start on Report.",
    cards: [good],
    ...over,
  });

  it("accepts a good rewrite, matched to its card by ref", () => {
    const r = checkWriting(cards, "This week, start Report early.", writing(), TODAY);
    expect(r.cards.get(cards[0].key)).toEqual({ action: good.action, why: good.why });
    expect(r.cards.size).toBe(1);
    expect(r.focus).toBe("This week, get a head start on Report.");
    expect(r.rejected).toEqual([]);
  });

  it("keeps the template for a card whose rewrite breaks a rule, and for cards it skipped", () => {
    const r = checkWriting(cards, null, writing({ cards: [{ ...good, why: "Busy weeks cost you 30 pts." }] }), TODAY);
    expect(r.cards.size).toBe(0);
    expect(r.rejected[0]).toMatchObject({ key: cards[0].key });
  });

  it("ignores refs it doesn't know and a card written twice", () => {
    const r = checkWriting(
      cards,
      null,
      writing({ cards: [{ ...good, ref: "c9" }, good, { ...good, action: "Another try." }] }),
      TODAY,
    );
    expect([...r.cards.keys()]).toEqual([cards[0].key]);
    expect(r.cards.get(cards[0].key)!.action).toBe(good.action);
  });

  it("rejects a focus sentence with an invented number or too many words", () => {
    expect(
      checkWriting(cards, null, writing({ focus: "This week, spend 9 hours on Report." }), TODAY).focus,
    ).toBeNull();
    expect(checkWriting(cards, null, writing({ focus: "word ".repeat(30) }), TODAY).focus).toBeNull();
    expect(checkWriting(cards, null, writing({ focus: "" }), TODAY).focus).toBeNull();
  });
});

describe("writeCards", () => {
  const stub = (parse: () => Promise<unknown>) => ({ messages: { parse } }) as unknown as MessagesClient;
  const deps = (parse: () => Promise<unknown>) => ({ client: stub(parse), model: "claude-test" });
  const ok = (parsed: PlanWriting) => async () => ({ stop_reason: "end_turn", parsed_output: parsed });

  it("returns the accepted rewrites", async () => {
    const r = await writeCards([card()], TODAY, null, deps(ok({ focus: "This week, start Report.", cards: [good] })));
    expect(r.cards.size).toBe(1);
  });

  it("asks for nothing when there are no cards", async () => {
    const r = await writeCards(
      [],
      TODAY,
      null,
      deps(async () => assertNever()),
    );
    expect(r.cards.size).toBe(0);
  });

  it("turns an API error into a safe message with no key or raw response", async () => {
    const err = new Anthropic.AuthenticationError(
      401,
      { error: { message: "bad key sk-ant-SECRET" } },
      "bad key sk-ant-SECRET",
      new Headers(),
    );
    const failure = writeCards(
      [card()],
      TODAY,
      null,
      deps(async () => {
        throw err;
      }),
    );
    await expect(failure).rejects.toBeInstanceOf(PlanWriterError);
    await expect(failure).rejects.not.toThrow(/SECRET|sk-ant/);
  });

  it("fails on a refusal, a cut-off reply or an unreadable one", async () => {
    for (const reply of [
      { stop_reason: "refusal", parsed_output: null },
      { stop_reason: "max_tokens", parsed_output: { focus: "", cards: [] } },
      { stop_reason: "end_turn", parsed_output: null },
    ])
      await expect(
        writeCards(
          [card()],
          TODAY,
          null,
          deps(async () => reply),
        ),
      ).rejects.toBeInstanceOf(PlanWriterError);
  });
});

function assertNever(): never {
  throw new Error("should not be called");
}
