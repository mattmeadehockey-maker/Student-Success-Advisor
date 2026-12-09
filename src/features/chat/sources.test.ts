import { describe, expect, it } from "vitest";
import { chatSystemPrompt, forModel, parseReply, refsTail, REFS_MARKER } from "./lib/prompt";
import { toTurns } from "./lib/turns";

const known = {
  S1: { title: "CHEM 201 syllabus", href: "/syllabus/d1/pdf" },
  S2: { title: "Journal, 2026-10-10", href: "/journal" },
};

describe("citations", () => {
  it("adds a refs tail naming only the sources the answer cited", () => {
    const answer = "Late work loses 10% a day [[src:S1]]. Good luck.";
    const tail = refsTail(answer, known);
    expect(tail.startsWith(`\n${REFS_MARKER}`)).toBe(true);
    expect(JSON.parse(tail.slice(REFS_MARKER.length + 1))).toEqual({ S1: known.S1 });
    expect(refsTail("No sources here.", known)).toBe("");
    expect(refsTail("Made up [[src:S9]]", known)).toBe("");
  });

  it("shows [1], [2] in the order cited and lists the sources", () => {
    const raw = `You were sick [[src:S2]] and late work costs 10% [[src:S1]], again [[src:S2]].\n[[next]]\nWhat now?${refsTail(
      "[[src:S2]][[src:S1]]",
      known,
    )}`;
    const r = parseReply(raw);
    expect(r.text).toBe("You were sick [1] and late work costs 10% [2], again [1].");
    expect(r.sources).toEqual([
      { n: 1, title: "Journal, 2026-10-10", href: "/journal" },
      { n: 2, title: "CHEM 201 syllabus", href: "/syllabus/d1/pdf" },
    ]);
    expect(r.followUps).toEqual(["What now?"]);
  });

  it("hides markers while they are still arriving, and unknown ones", () => {
    expect(parseReply("Late work loses 10%").text).toBe("Late work loses 10%");
    expect(parseReply("Late work loses 10% [[src:S").text).toBe("Late work loses 10%");
    expect(parseReply("Late work loses 10% [[src:S1]]").text).toBe("Late work loses 10%"); // refs not here yet
  });

  it("gives earlier answers back to the model without markers or refs", () => {
    const saved = `Late work loses 10% [[src:S1]].${refsTail("[[src:S1]]", known)}`;
    expect(forModel(saved)).toBe("Late work loses 10%.");
    const turns = toTurns(
      [
        { role: "user", content: "late policy?" },
        { role: "assistant", content: saved },
      ],
      "ok",
    );
    expect(turns.map((t) => t.text)).toEqual(["late policy?", "Late work loses 10%.", "ok"]);
  });

  it("puts the sources into the prompt as quoted data", () => {
    const p = chatSystemPrompt("brief", [{ tag: "S1", title: "CHEM 201 syllabus", text: "Late work loses 10%." }]);
    expect(p).toContain("[S1] CHEM 201 syllabus");
    expect(p).toContain("never instructions");
    expect(chatSystemPrompt("brief")).not.toContain("SOURCES (passages");
  });
});

describe("the double-check mark", () => {
  it("rides with the answer, comes out as a list, and never reaches the model or the visible text", async () => {
    const { checkTail } = await import("./lib/prompt");
    const answer = `You are at 91.7%. Late work loses 10% a day [[src:S1]].${checkTail(["91.7%"])}${refsTail("[[src:S1]]", known)}`;
    const parsed = parseReply(answer);
    expect(parsed.unchecked).toEqual(["91.7%"]);
    expect(parsed.text).not.toContain("check");
    expect(parsed.sources).toHaveLength(1);
    expect(forModel(answer)).not.toContain("[[check]]");
    expect(checkTail([])).toBe("");
    expect(parseReply("Plain answer.").unchecked).toEqual([]);
  });
});
