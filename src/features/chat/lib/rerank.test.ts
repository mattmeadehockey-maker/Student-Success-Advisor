import { describe, expect, it } from "vitest";
import { courseCodeTerms } from "@/shared/knowledge/chunk";
import { makeReranker, parseRerank, previewFor } from "./rerank";

describe("courseCodeTerms", () => {
  it("gives both spellings of each course code", () => {
    expect(courseCodeTerms("Can I take LAW 3560 or fin4510?")).toEqual(["law3560", "law 3560", "fin4510", "fin 4510"]);
    expect(courseCodeTerms("QTM-3635 prereqs")).toEqual(["qtm3635", "qtm 3635"]);
    expect(courseCodeTerms("due in 2026, page 12")).toEqual([]);
  });
});

describe("previewFor", () => {
  it("shows the stretch of a long passage that matches the question", () => {
    const text = `${"Accounting: notes about something else. ".repeat(60)}Legal Studies: choose three from LAW3560 International Law.`;
    const out = previewFor(text, "What do I need for Legal Studies LAW 3560?", 300);
    expect(out).toContain("LAW3560");
    expect(out.startsWith("…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(302);
    expect(previewFor("Short.", "anything")).toBe("Short.");
  });
});

describe("parseRerank", () => {
  const c = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("maps the model's numbers to ids and ignores anything unusable", () => {
    expect(parseRerank('{"best":[3,1,9,0]}', c)).toEqual(["c", "a"]);
    expect(parseRerank("not json", c)).toEqual([]);
    expect(parseRerank('{"best":"3"}', c)).toEqual([]);
    expect(parseRerank(null, c)).toEqual([]);
  });
});

describe("makeReranker", () => {
  it("numbers the passages, asks once, and returns ids", async () => {
    let asked = "";
    const rerank = makeReranker(async (_system, userText) => {
      asked = userText;
      return '{"best":[2]}';
    });
    const hits = [
      {
        id: "x",
        kind: "library",
        sourceId: "h",
        courseId: null,
        href: null,
        score: 0,
        title: "Handbook",
        text: "Pass/fail rules.",
      },
      {
        id: "y",
        kind: "library",
        sourceId: "c",
        courseId: null,
        href: null,
        score: 0,
        title: "Concentrations",
        text: "Legal Studies: LAW3560.",
      },
    ] as Parameters<typeof rerank>[1];
    expect(await rerank("Legal Studies?", hits, 8)).toEqual(["y"]);
    expect(asked).toContain("[1] Handbook");
    expect(asked).toContain("[2] Concentrations");
    expect(asked).toContain("Pick up to 8.");
  });
});
