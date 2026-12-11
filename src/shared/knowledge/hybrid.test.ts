import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { accountProfiles, knowledgeChunks, knowledgeVectors } from "@/shared/db/schema";
import { unitVector } from "@/shared/gemini/client";
import { hashText } from "./chunk";
import {
  blobToVector,
  embedMissing,
  fuseRanks,
  hybridSearch,
  vectorSearch,
  vectorToBlob,
  writeSource,
  type Embedder,
  type Passage,
} from "./store";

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
  title: "Syllabus",
  contentHash: hashText(over.text),
  ...over,
});

/**
 * A fake embedder that puts text on three axes by topic, so "meaning" is predictable: late work, exams, money.
 * Records what it was asked to embed.
 */
function fakeEmbedder() {
  const calls: { texts: string[]; task: string }[] = [];
  const embed: Embedder = async (texts, task) => {
    calls.push({ texts, task });
    return texts.map((t) => {
      const s = t.toLowerCase();
      return unitVector([
        /late|tardy|overdue|penalt/.test(s) ? 1 : 0.01,
        /exam|midterm|final|test/.test(s) ? 1 : 0.01,
        /tuition|refund|fee|money/.test(s) ? 1 : 0.01,
      ]);
    });
  };
  return { embed, calls };
}

describe("vectors", () => {
  it("survive the trip to the database and back", () => {
    const v = unitVector([3, 4]);
    expect([...blobToVector(vectorToBlob(v))]).toEqual([...v]);
    expect(v[0]).toBeCloseTo(0.6);
  });
});

describe("fuseRanks", () => {
  it("puts what both lists liked first and keeps the rest", () => {
    const x = (id: string) => ({ id });
    const fused = fuseRanks(
      [
        [x("a"), x("b"), x("c")],
        [x("c"), x("d"), x("a")],
      ],
      4,
    );
    expect(
      fused
        .map((h) => h.id)
        .slice(0, 2)
        .sort(),
    ).toEqual(["a", "c"]);
    expect(fused.map((h) => h.id)).toContain("d");
    expect(fused).toHaveLength(4);
  });

  it("keeps each list's best even when passages found by both crowd the top", () => {
    const x = (id: string) => ({ id });
    // The keyword list's best (a library passage with no vector yet) appears in only one list.
    const keyword = [x("lib1"), x("lib2"), x("s1"), x("s2"), x("s3"), x("s4")];
    const meaning = [x("s1"), x("s2"), x("s3"), x("s4"), x("s5"), x("s6")];
    expect(fuseRanks([keyword, meaning], 4).map((h) => h.id)).not.toContain("lib1");
    const kept = fuseRanks([keyword, meaning], 4, 60, 2).map((h) => h.id);
    expect(kept).toEqual(expect.arrayContaining(["lib1", "lib2", "s1", "s2"]));
    expect(kept).toHaveLength(4);
  });
});

describe("embedMissing and vectorSearch", () => {
  it("embeds only passages without a vector, and only the owner's", async () => {
    const { db, a, b } = twoStudents();
    writeSource(db, a, [p({ text: "Submissions turned in after the deadline lose 10% a day." })]);
    writeSource(db, b, [p({ text: "Bob's notes on the midterm." })]);
    const { embed, calls } = fakeEmbedder();
    expect(await embedMissing(db, a, embed, "m1")).toBe(1);
    expect(calls[0].task).toBe("RETRIEVAL_DOCUMENT");
    expect(calls[0].texts[0]).toContain("Syllabus\n");
    expect(await embedMissing(db, a, embed, "m1")).toBe(0);
    // A new model embeds again.
    expect(await embedMissing(db, a, embed, "m2")).toBe(1);
    expect(db.select().from(knowledgeVectors).all()).toHaveLength(1); // one row per passage, latest model
  });

  it("goes with its passage when the passage is rewritten", async () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Late work loses 10%." })]);
    const { embed } = fakeEmbedder();
    await embedMissing(db, a, embed, "m1");
    writeSource(db, a, [p({ text: "Late work loses 20%." })]);
    expect(db.select().from(knowledgeVectors).all()).toHaveLength(0);
  });

  it("finds by meaning but never another student's passages", async () => {
    const { db, a, b } = twoStudents();
    writeSource(db, a, [p({ text: "Submissions after the deadline get a penalty of 10% per day." })]);
    writeSource(db, a, [p({ sourceId: "doc2", text: "The midterm covers chapters 1 to 4." })]);
    writeSource(db, b, [p({ text: "Overdue work: Bob's penalty notes." })]);
    const { embed } = fakeEmbedder();
    await embedMissing(db, a, embed, "m1");
    await embedMissing(db, b, embed, "m1");
    const [q] = await embed(["is tardy homework marked down?"], "RETRIEVAL_QUERY");
    const hits = vectorSearch(db, a, q, "m1", { limit: 5 });
    expect(hits[0].sourceId).toBe("doc1");
    expect(
      hits.every(
        (h) =>
          db
            .select()
            .from(knowledgeChunks)
            .all()
            .find((c) => c.id === h.id)?.studentId === a,
      ),
    ).toBe(true);
  });

  it("only returns library passages for the student's school", async () => {
    const { db, a } = twoStudents();
    db.insert(accountProfiles).values({ studentId: a, school: "Babson College" }).run();
    writeSource(db, null, [
      p({ kind: "library", sourceId: "lib1", school: "Babson", title: "Tuition", text: "Tuition refund schedule." }),
    ]);
    writeSource(db, null, [
      p({ kind: "library", sourceId: "lib2", school: "Bentley", title: "Tuition", text: "Tuition refund rules." }),
    ]);
    const { embed } = fakeEmbedder();
    await embedMissing(db, null, embed, "m1");
    const [q] = await embed(["money back if I withdraw?"], "RETRIEVAL_QUERY");
    expect(vectorSearch(db, a, q, "m1").map((h) => h.sourceId)).toEqual(["lib1"]);
  });
});

describe("hybridSearch", () => {
  it("finds a passage that shares no words with the question", async () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Submissions after the deadline get a penalty of 10% per day." })]);
    writeSource(db, a, [p({ sourceId: "doc2", text: "Office hours are on Tuesdays." })]);
    const { embed } = fakeEmbedder();
    await embedMissing(db, a, embed, "m1");
    const hits = await hybridSearch(db, a, "tardy homework?", { embed, model: "m1", limit: 3 });
    expect(hits[0]?.sourceId).toBe("doc1");
  });

  it("falls back to keywords when embedding fails or is off", async () => {
    const { db, a } = twoStudents();
    writeSource(db, a, [p({ text: "Late work loses 10%." })]);
    const broken: Embedder = async () => {
      throw new Error("down");
    };
    expect((await hybridSearch(db, a, "late work", { embed: broken, model: "m1" }))[0]?.sourceId).toBe("doc1");
    expect((await hybridSearch(db, a, "late work"))[0]?.sourceId).toBe("doc1");
  });
});
