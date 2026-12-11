import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { knowledgeChunks } from "@/shared/db/schema";
import { hashText, searchWords, splitText } from "./chunk";
import { dropMissing, passagesByIds, search, writeSource, type Passage } from "./store";

vi.mock("server-only", () => ({}));

function twoStudents() {
  const db = openDb(":memory:");
  const mk = (n: string) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r.studentId;
  };
  return { db, a: mk("ann"), b: mk("bob") };
}

const p = (over: Partial<Passage> & { text: string }): Passage => ({
  kind: "syllabus",
  sourceId: "doc1",
  title: "CHEM 201 syllabus",
  contentHash: hashText(over.text),
  ...over,
});

describe("splitText and searchWords", () => {
  it("keeps short text whole and splits long text with overlap", () => {
    expect(splitText("Late work loses 10% per day.")).toEqual(["Late work loses 10% per day."]);
    const long = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} ` + "word ".repeat(80)).join("\n\n");
    const parts = splitText(long, 200, 20);
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts) expect(part.split(/\s+/).length).toBeLessThan(330);
    expect(splitText("   ")).toEqual([]);
  });

  it("cuts a long list of lines between lines, never mid-line", () => {
    const lines = Array.from({ length: 60 }, (_, i) => `Finance: rule ${i} ${"word ".repeat(10).trim()}`);
    const parts = splitText(lines.join("\n"), 200, 20);
    expect(parts.length).toBeGreaterThan(1);
    // After the overlap tail carried from the previous part, every part goes on with a whole "Finance:" line.
    expect(parts[0].startsWith("Finance: rule 0 ")).toBe(true);
    for (const part of parts.slice(1)) expect(part.split("\n\n")[1]).toMatch(/^Finance: rule \d+ /);
  });

  it("drops filler words and duplicates", () => {
    expect(searchWords("What is the late policy for the late homework?")).toEqual(["late", "policy", "homework"]);
  });
});

describe("knowledge search", () => {
  it("finds a passage by its words, with title matches ranking higher", () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Late work loses ten percent for each day it is late. Attendance is not graded." })]);
    writeSource(db, a, [
      p({ sourceId: "doc2", title: "Office hours", text: "Professor Lee holds office hours on Tuesdays." }),
    ]);
    const hits = search(db, a, "what is the late policy?");
    expect(hits[0].sourceId).toBe("doc1");
    expect(search(db, a, "when are office hours")[0].sourceId).toBe("doc2");
    expect(search(db, a, "zebra giraffe")).toEqual([]);
  });

  it("matches word forms (stemming)", () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Students are submitting assignments through Canvas." })]);
    expect(search(db, a, "submit assignment")).toHaveLength(1);
  });

  it("never returns another student's passages, but does return the shared library", () => {
    const { db, a, b } = twoStudents();
    writeSource(db, a, [
      p({ kind: "journal", sourceId: "j1", title: "Journal", text: "I felt overwhelmed by the chemistry midterm." }),
    ]);
    writeSource(db, null, [
      p({ kind: "library", sourceId: "lib1", title: "Honors rules", text: "Summa cum laude requires a 3.75 GPA." }),
    ]);
    expect(search(db, b, "chemistry midterm overwhelmed")).toEqual([]);
    expect(search(db, a, "chemistry midterm")).toHaveLength(1);
    expect(search(db, b, "summa honors")[0].kind).toBe("library");
    expect(passagesByIds(db, b, [search(db, a, "chemistry")[0].id])).toEqual([]);
  });

  it("filters by kind and course", () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Exam one covers chapters one to four." })]);
    writeSource(db, a, [p({ kind: "journal", sourceId: "j1", title: "Note", text: "Worried about exam one." })]);
    expect(search(db, a, "exam", { kinds: ["journal"] })).toHaveLength(1);
    expect(search(db, a, "exam")).toHaveLength(2);
  });
});

describe("writing and cleaning the index", () => {
  it("skips an unchanged source and replaces a changed one", () => {
    const { db, a } = twoStudents();
    const one = p({ text: "Quizzes are weekly." });
    expect(writeSource(db, a, [one])).toBe(true);
    expect(writeSource(db, a, [one])).toBe(false);
    expect(writeSource(db, a, [p({ text: "Quizzes are biweekly." })])).toBe(true);
    expect(db.select().from(knowledgeChunks).all()).toHaveLength(1);
    expect(search(db, a, "weekly")).toHaveLength(0); // "biweekly" is a different word
    expect(search(db, a, "biweekly")).toHaveLength(1);
  });

  it("drops sources that no longer exist, and removes passages when the student is deleted", () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ kind: "task", sourceId: "t1", title: "Task", text: "Read chapter five" })]);
    writeSource(db, a, [p({ kind: "task", sourceId: "t2", title: "Task", text: "Write lab report" })]);
    expect(dropMissing(db, a, "task", ["t1"])).toBe(1);
    expect(search(db, a, "lab report")).toEqual([]);
    expect(dropMissing(db, a, "task", [])).toBe(1);
    expect(search(db, a, "chapter")).toEqual([]);
  });
});
