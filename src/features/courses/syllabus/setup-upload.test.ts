/**
 * The quick setup's syllabus drop: each PDF is read (a fixed fake reading here), matched to the student's course by
 * code or title, and "Looks right" saves it without asking for a goal grade.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/shared/db/connection";
import type { SyllabusExtraction } from "./extraction-schema";

const h = vi.hoisted(() => ({
  db: null as unknown as Db,
  current: "",
  root: "",
  reading: null as unknown as SyllabusExtraction,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`NEXT_REDIRECT ${to}`);
  },
}));
vi.mock("@/shared/db/client", () => ({
  get db() {
    return h.db;
  },
}));
vi.mock("@/shared/data/courses", async () => {
  const { students } = await import("@/shared/db/schema");
  const { eq: equals } = await import("drizzle-orm");
  return {
    getCurrentStudent: async () => h.db.select().from(students).where(equals(students.id, h.current)).get() ?? null,
  };
});
vi.mock("@/shared/gemini/config", () => ({ geminiConfigured: () => true, claimAi: () => ({ ok: true }) }));
vi.mock("./service", async () => {
  const m = await import("./uploads");
  return {
    runExtraction: async () => ({ extraction: structuredClone(h.reading), model: "test-model" }),
    saveUpload: (s: string, d: string, b: Uint8Array) => m.saveUpload(s, d, b, h.root),
    readUpload: (s: string, p: string) => m.readUpload(s, p, h.root),
    deleteUpload: (s: string, p: string) => m.deleteUpload(s, p, h.root),
  };
});

import { openDb } from "@/shared/db/connection";
import { courses, gradingCategories, students, syllabusDocs } from "@/shared/db/schema";
import { confirmSetupSyllabus, fileSetupSyllabus, uploadSetupSyllabus } from "./actions";

const due = (d: string) => ({ date: d, time: null, week: null, weekday: null, text: d });

const READING: SyllabusExtraction = {
  course: { code: "CHEM 201", name: "Organic Chemistry I", instructor: null, term: "Fall 2026", termStartDate: null },
  gradingMode: "weighted",
  categories: [
    { name: "Exams", weightPercent: 60, dropLowest: 0, sourceQuote: null },
    { name: "Labs", weightPercent: 40, dropLowest: 1, sourceQuote: null },
  ],
  gradeScale: [
    { letter: "A", minPercent: 93 },
    { letter: "B", minPercent: 83 },
    { letter: "C", minPercent: 73 },
    { letter: "F", minPercent: 0 },
  ],
  assignments: [
    {
      title: "Midterm",
      category: "Exams",
      due: due("2026-10-15"),
      pointsPossible: 100,
      isExtraCredit: false,
      sourceQuote: null,
    },
    {
      title: "Lab 1",
      category: "Labs",
      due: due("2026-09-20"),
      pointsPossible: 10,
      isExtraCredit: false,
      sourceQuote: null,
    },
  ],
  keyDates: [],
  rules: [],
  warnings: [],
};

const pdf = (name = "chem.pdf") => {
  const f = new FormData();
  f.set("file", new File([new TextEncoder().encode("%PDF-1.4\n% test\n")], name, { type: "application/pdf" }));
  return f;
};

let a = "";
let b = "";
let chem = "";
let fin = "";

beforeEach(() => {
  h.db = openDb(":memory:");
  h.root = fs.mkdtempSync(path.join(os.tmpdir(), "setup-upload-"));
  h.reading = READING;
  a = h.db.insert(students).values({ name: "A" }).returning().get().id;
  b = h.db.insert(students).values({ name: "B" }).returning().get().id;
  const add = (studentId: string, code: string, name: string) =>
    h.db
      .insert(courses)
      .values({ studentId, code, name, term: "Fall 2026", termStartDate: "2026-09-01" })
      .returning()
      .get().id;
  chem = add(a, "CHEM 201", "Organic Chemistry I");
  fin = add(a, "FIN 2000", "Intro to Finance");
  add(b, "CHEM 201", "Organic Chemistry I");
  h.current = a;
});

afterAll(() => {
  if (h.root) fs.rmSync(h.root, { recursive: true, force: true });
});

describe("the setup's syllabus drop", () => {
  it("matches a read syllabus to the course and saves it on Looks right, keeping no goal grade", async () => {
    const card = await uploadSetupSyllabus(pdf());
    expect(card).toMatchObject({ state: "read", courseId: chem, courseCode: "CHEM 201" });
    if ("error" in card) throw new Error(card.error);
    expect(card.summary).toContain("Exams 60%");

    const saved = await confirmSetupSyllabus(card.docId);
    expect(saved).toMatchObject({ state: "saved", courseId: chem });
    const cats = h.db.select().from(gradingCategories).where(eq(gradingCategories.courseId, chem)).all();
    expect(cats.map((c) => [c.name, c.weight]).sort()).toEqual([
      ["Exams", 60],
      ["Labs", 40],
    ]);
    expect(h.db.select().from(courses).where(eq(courses.id, chem)).get()!.targetGrade).toBeNull();
  });

  it("asks which course when nothing matches, and files it under the one picked", async () => {
    h.reading = { ...READING, course: { ...READING.course, code: "XYZ 999", name: "Something else" } };
    const card = await uploadSetupSyllabus(pdf("other.pdf"));
    expect(card).toMatchObject({ state: "pick", courseId: null });
    if ("error" in card) throw new Error(card.error);
    expect(await fileSetupSyllabus(card.docId, fin)).toMatchObject({ state: "read", courseId: fin });
  });

  it("refuses files that aren't PDFs and other students' courses and uploads", async () => {
    const f = new FormData();
    f.set("file", new File([new TextEncoder().encode("hello")], "notes.txt"));
    expect(await uploadSetupSyllabus(f)).toEqual({ error: "notes.txt isn't a PDF." });

    const card = await uploadSetupSyllabus(pdf());
    if ("error" in card) throw new Error(card.error);
    const theirs = h.db.select().from(courses).where(eq(courses.studentId, b)).get()!.id;
    expect(await fileSetupSyllabus(card.docId, theirs)).toEqual({ error: "Course not found." });

    h.current = b;
    expect(await confirmSetupSyllabus(card.docId)).toMatchObject({ error: expect.any(String) });
    expect(h.db.select().from(syllabusDocs).where(eq(syllabusDocs.id, card.docId)).get()!.status).toBe("ready");
  });
});
