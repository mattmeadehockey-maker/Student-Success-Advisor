import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { accountProfiles } from "@/shared/db/schema";
import { addLibraryDoc, deleteLibraryDoc, knownSchools, libraryDocFor, listLibraryDocs } from "./library";
import { passagesByIds, schoolsMatch, search } from "./store";

vi.mock("server-only", () => ({}));

function setup() {
  const db = openDb(":memory:");
  const mk = (n: string, school: string | null) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    if (school) db.insert(accountProfiles).values({ studentId: r.studentId, school }).run();
    return r.studentId;
  };
  return { db, babson: mk("ann", "Babson College"), other: mk("bob", "State U"), none: mk("cy", null) };
}

describe("school library", () => {
  it("gives each student their own school's documents plus general ones, never another school's", () => {
    const { db, babson, other, none } = setup();
    const own = addLibraryDoc(db, {
      title: "Babson honors policy",
      kind: "policy",
      school: "babson college ",
      text: "Cum laude honors require a 3.40 GPA at Babson.",
    });
    const general = addLibraryDoc(db, {
      title: "Study tips",
      kind: "guide",
      text: "Honors students review notes weekly.",
    });
    expect(own && general).toBeTruthy();
    const ids = (s: string) => search(db, s, "honors").map((h) => h.sourceId);
    expect(ids(babson).sort()).toEqual([own, general].sort());
    expect(ids(other)).toEqual([general]);
    expect(ids(none)).toEqual([general]);
    expect(libraryDocFor(db, other, own!)).toBeNull();
    expect(libraryDocFor(db, babson, own!)?.text).toContain("3.40 GPA");
    const chunk = search(db, babson, "cum laude")[0];
    expect(passagesByIds(db, babson, [chunk.id])).toHaveLength(1);
    expect(passagesByIds(db, other, [chunk.id])).toHaveLength(0);
  });

  it("deletes a document and its passages, lists schools, and rejects empty text", () => {
    const { db, babson } = setup();
    const id = addLibraryDoc(db, {
      title: "Add/drop",
      kind: "policy",
      school: "Babson College",
      text: "Drop deadline is Friday.",
    })!;
    expect(search(db, babson, "drop deadline")).toHaveLength(1);
    expect(knownSchools(db)).toEqual(["Babson College", "State U"]);
    expect(deleteLibraryDoc(db, id)).toBe(true);
    expect(search(db, babson, "drop deadline")).toEqual([]);
    expect(listLibraryDocs(db)).toEqual([]);
    expect(addLibraryDoc(db, { title: "Empty", kind: "guide", text: "   " })).toBeNull();
  });
});

describe("school names", () => {
  it("match with different case, punctuation and a shortened form, but not different schools", () => {
    expect(schoolsMatch("Babson", "Babson College")).toBe(true);
    expect(schoolsMatch("babson college", "Babson College ")).toBe(true);
    expect(schoolsMatch("The Babson College", "babson")).toBe(true);
    expect(schoolsMatch("State U", "Babson College")).toBe(false);
    expect(schoolsMatch("Babson", "Bab")).toBe(false);
    expect(schoolsMatch(null, "Babson")).toBe(false);
  });

  it("gives a student who typed a short name their school's documents", () => {
    const { db, none } = setup();
    db.insert(accountProfiles).values({ studentId: none, school: "Babson" }).run();
    const id = addLibraryDoc(db, {
      title: "Honors",
      kind: "policy",
      school: "Babson College",
      text: "Honors need 3.40.",
    });
    expect(search(db, none, "honors").map((h) => h.sourceId)).toEqual([id]);
    expect(libraryDocFor(db, none, id!)).not.toBeNull();
  });
});
