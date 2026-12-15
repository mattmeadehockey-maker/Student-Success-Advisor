import { beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "@/shared/auth/accounts";
import { openDb, type Db } from "@/shared/db/connection";
import { accountProfiles, sharedSyllabi } from "@/shared/db/schema";
import type { DraftCategory, SyllabusDraft } from "./draft";
import { offerFor, shareSetup } from "./shared-setup";
import { applySetup } from "./shared-setup-apply";

let db: Db;
let n = 0;

beforeEach(() => {
  db = openDb(":memory:");
  n = 0;
});

function student(school: string | null) {
  n++;
  const made = createAccount(db, { username: `u${n}`, email: `u${n}@x.test`, passwordHash: "x" });
  if (!made.ok) throw new Error(made.message);
  db.insert(accountProfiles).values({ studentId: made.studentId, school }).run();
  return made.studentId;
}

const cat = (name: string, weight: number | null, dropLowest = 0, include = true): DraftCategory => ({
  key: name,
  name,
  weight,
  dropLowest,
  quote: null,
  existingId: null,
  include,
});

function draft(over: Partial<SyllabusDraft> = {}, code = "FIN 3520-01", term = "Fall 2026"): SyllabusDraft {
  return {
    courseId: null,
    course: {
      code,
      name: "Corporate Finance",
      instructor: "Dr. Secret Name",
      term,
      termStartDate: "2026-09-01",
      targetGrade: "",
      passingPercent: null,
    },
    gradingMode: "weighted",
    categories: [cat("Exams", 60), cat("Homework", 40, 1)],
    useScale: true,
    gradeScale: [
      { letter: "A", minPercent: 93 },
      { letter: "B", minPercent: 83 },
    ],
    assignments: [],
    refile: [],
    keyDates: [],
    rules: [],
    warnings: [],
    ...over,
  };
}

describe("shared syllabus setups", () => {
  it("offers a classmate's setup for the same school, code and term, written differently", () => {
    const a = student("Babson College");
    const b = student("babson");
    expect(shareSetup(db, a, draft())).toBe(true);
    const offer = offerFor(db, b, draft({}, "fin3520 01", "fall 2026"));
    expect(offer?.confirmed).toBe(1);
    expect(offer?.setup.categories).toEqual([
      { name: "Exams", weight: 60, dropLowest: 0 },
      { name: "Homework", weight: 40, dropLowest: 1 },
    ]);
  });

  it("offers nothing for another school, another section, another term, or a student with no school", () => {
    shareSetup(db, student("Babson College"), draft());
    expect(offerFor(db, student("Tufts University"), draft())).toBeNull();
    expect(offerFor(db, student("Babson College"), draft({}, "FIN 3520-02"))).toBeNull();
    expect(offerFor(db, student("Babson College"), draft({}, "FIN 3520-01", "Spring 2027"))).toBeNull();
    expect(offerFor(db, student(null), draft())).toBeNull();
  });

  it("shares nothing without a school, a code, a term or any categories", () => {
    expect(shareSetup(db, student(null), draft())).toBe(false);
    const s = student("Babson");
    expect(shareSetup(db, s, draft({}, "", "Fall 2026"))).toBe(false);
    expect(shareSetup(db, s, draft({}, "FIN 1", " "))).toBe(false);
    expect(shareSetup(db, s, draft({ categories: [cat("Exams", 100, 0, false)] }))).toBe(false);
    expect(db.select().from(sharedSyllabi).all()).toEqual([]);
  });

  it("keeps only the setup: no student id, instructor, course name or assignments", () => {
    shareSetup(db, student("Babson"), draft());
    const row = db.select().from(sharedSyllabi).get()!;
    expect(Object.keys(row).sort()).toEqual(
      [
        "codeKey",
        "confirmedCount",
        "createdAt",
        "id",
        "institutionId",
        "school",
        "setupJson",
        "termKey",
        "updatedAt",
      ].sort(),
    );
    expect(row.setupJson).not.toContain("Secret");
    expect(row.setupJson).not.toContain("Corporate");
  });

  it("counts a repeat confirmation of the same setup, and lets a different one replace it", () => {
    shareSetup(db, student("Babson"), draft());
    shareSetup(db, student("Babson"), draft());
    expect(offerFor(db, student("Babson"), draft())?.confirmed).toBe(2);
    shareSetup(db, student("Babson"), draft({ categories: [cat("Exams", 100)] }));
    const offer = offerFor(db, student("Babson"), draft());
    expect(offer?.confirmed).toBe(1);
    expect(offer?.setup.categories).toEqual([{ name: "Exams", weight: 100, dropLowest: 0 }]);
    expect(db.select().from(sharedSyllabi).all()).toHaveLength(1);
  });

  it("stays when the student who shared it deletes their account", () => {
    const a = student("Babson");
    shareSetup(db, a, draft());
    db.delete(accountProfiles).run();
    expect(db.select().from(sharedSyllabi).all()).toHaveLength(1);
  });
});

describe("applySetup", () => {
  const setup = {
    gradingMode: "weighted" as const,
    categories: [
      { name: "exams", weight: 50, dropLowest: 0 },
      { name: "Quizzes", weight: 50, dropLowest: 2 },
    ],
    useScale: true,
    gradeScale: [{ letter: "A", minPercent: 90 }],
  };

  it("takes weights and drops by category name, adds the ones the draft lacks, and keeps assignments", () => {
    const base = draft({
      categories: [cat("Exams", 30), cat("Homework", 70)],
      assignments: [
        {
          key: "a1",
          title: "Midterm",
          categoryKey: "Exams",
          due: { date: null, time: null, relative: null, text: null, edited: false },
          points: 100,
          isExtraCredit: false,
          quote: null,
          existingId: null,
          include: true,
        },
      ],
    });
    const out = applySetup(base, setup);
    expect(out.categories.map((c) => [c.name, c.weight, c.dropLowest])).toEqual([
      ["Exams", 50, 0],
      ["Homework", 70, 0],
      ["Quizzes", 50, 2],
    ]);
    expect(out.assignments).toBe(base.assignments);
    expect(out.gradeScale).toEqual([{ letter: "A", minPercent: 90 }]);
    expect(out.course).toBe(base.course);
  });
});
