import { describe, expect, it, vi } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb } from "@/shared/db/connection";
import { search } from "@/shared/knowledge/store";
import {
  addStudentFile,
  fileCounts,
  hasAnyFile,
  indexedFileText,
  listFiles,
  ownedFile,
  promotableFiles,
  removeStudentFile,
} from "./store";
import { eq } from "drizzle-orm";
import { studentFiles } from "@/shared/db/schema";

vi.mock("server-only", () => ({}));

function setup() {
  const db = openDb(":memory:");
  const mk = (n: string) => {
    const r = createAccount(db, { username: n, email: `${n}@example.com`, passwordHash: "x" });
    if (!r.ok) throw new Error(r.message);
    return r.studentId;
  };
  return { db, ann: mk("ann"), bob: mk("bob") };
}

const TEXT =
  "Finance concentration requirements. Students must complete FIN 3520 and two electives from the approved list.";

describe("student files", () => {
  it("makes a document searchable by its owner, citing the file", () => {
    const { db, ann } = setup();
    addStudentFile(db, ann, {
      id: "f1",
      filePath: "x",
      originalName: "Finance reqs.pdf",
      kind: "requirements",
      text: TEXT,
    });
    const hits = search(db, ann, "finance concentration electives");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ kind: "file", sourceId: "f1", title: "Finance reqs", href: "/files/f1/pdf" });
  });

  it("never shows one student's file to another", () => {
    const { db, ann, bob } = setup();
    addStudentFile(db, ann, { id: "f1", filePath: "x", originalName: "a.pdf", kind: "policy", text: TEXT });
    expect(search(db, bob, "finance concentration electives")).toEqual([]);
    expect(ownedFile(db, bob, "f1")).toBeUndefined();
    expect(listFiles(db, bob)).toEqual([]);
    expect(removeStudentFile(db, bob, "f1")).toBeUndefined();
    expect(listFiles(db, ann)).toHaveLength(1);
  });

  it("removing a file removes its passages", () => {
    const { db, ann } = setup();
    addStudentFile(db, ann, { id: "f1", filePath: "x", originalName: "a.pdf", kind: "policy", text: TEXT });
    expect(removeStudentFile(db, ann, "f1")?.id).toBe("f1");
    expect(search(db, ann, "finance concentration")).toEqual([]);
    expect(indexedFileText(db, ann, "f1")).toBe("");
  });

  it("keeps a scanned file (no text) without indexing it", () => {
    const { db, ann } = setup();
    const f = addStudentFile(db, ann, { id: "f2", filePath: "x", originalName: "scan.pdf", kind: "other", text: "" });
    expect(f.status).toBe("needs_ocr");
    expect(search(db, ann, "anything")).toEqual([]);
  });

  it("counts files stored and added today", () => {
    const { db, ann } = setup();
    addStudentFile(db, ann, { id: "f1", filePath: "x", originalName: "a.pdf", kind: "policy", text: TEXT });
    expect(fileCounts(db, ann)).toEqual({ today: 1, stored: 1 });
    expect(fileCounts(db, ann, Date.now() + 2 * 86_400_000)).toEqual({ today: 0, stored: 1 });
  });

  it("offers only shareable, readable, not-yet-added files to the admin", () => {
    const { db, ann } = setup();
    addStudentFile(db, ann, { id: "f1", filePath: "x", originalName: "a.pdf", kind: "policy", text: TEXT });
    addStudentFile(db, ann, { id: "f2", filePath: "x", originalName: "b.pdf", kind: "policy", text: TEXT + " more" });
    addStudentFile(db, ann, { id: "f3", filePath: "x", originalName: "c.pdf", kind: "other", text: "" });
    db.update(studentFiles).set({ shareable: false }).where(eq(studentFiles.id, "f2")).run();
    expect(promotableFiles(db).map((f) => f.id)).toEqual(["f1"]);
    db.update(studentFiles).set({ promotedLibraryDocId: "d1" }).where(eq(studentFiles.id, "f1")).run();
    expect(promotableFiles(db)).toEqual([]);
  });
});

describe("hasAnyFile", () => {
  it("is false for a new account and true once anything is dropped, for that student only", () => {
    const { db, ann, bob } = setup();
    expect(hasAnyFile(db, ann)).toBe(false);
    addStudentFile(db, ann, { id: "f1", filePath: "x", originalName: "a.pdf", kind: "policy", text: TEXT });
    expect(hasAnyFile(db, ann)).toBe(true);
    expect(hasAnyFile(db, bob)).toBe(false);
  });
});
