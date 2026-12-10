import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { openDb } from "@/shared/db/connection";
import {
  accountProfiles,
  canvasCourses,
  courses,
  gradingCategories,
  semesters,
  sharedSyllabi,
  students,
} from "@/shared/db/schema";
import { addFoundCourses, foundCourses } from "@/features/data/canvas/links";
import {
  applyClassmateSetup,
  classmateOffers,
  finishSetup,
  matchCourse,
  pauseSetup,
  reopenSetupFor,
  saveSetupStep,
  summarizeGrading,
} from "./setup-flow";
import { setupProgress } from "./setup-steps";

const NOW = new Date("2026-10-01T12:00:00Z");

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A", onboardingDoneAt: null }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  return { db, a, b };
}

function offer(
  db: ReturnType<typeof openDb>,
  studentId: string,
  id: string,
  extra: Partial<typeof canvasCourses.$inferInsert> = {},
) {
  db.insert(canvasCourses)
    .values({ studentId, canvasCourseId: id, name: `Course ${id}`, courseCode: id, lastSeenAt: NOW, ...extra })
    .run();
}

describe("found courses", () => {
  it("ticks this term's classes and leaves out past terms and non-classes", () => {
    const { db, a } = setup();
    offer(db, a, "CHEM-201-01", { name: "Organic Chemistry I", startDate: "2026-09-02", termName: "Fall 2026" });
    offer(db, a, "MKT-1000", { name: "Marketing", startDate: "2026-01-20", termName: "Spring 2026" });
    offer(db, a, "ORIENT", { name: "New Student Orientation 2026" });
    offer(db, a, "OLD", { name: "Stale", lastSeenAt: new Date("2026-07-01T00:00:00Z") });
    offer(db, a, "ECON1000", { name: "Microeconomics" }); // calendar link only: no dates
    const found = foundCourses(db, a, NOW);
    const by = Object.fromEntries(found.map((f) => [f.canvasCourseId, f]));
    expect(by["CHEM-201-01"]).toMatchObject({ code: "CHEM 201", suggested: true, note: "Fall 2026" });
    expect(by["ECON1000"].suggested).toBe(true);
    expect(by["MKT-1000"]).toMatchObject({ suggested: false, note: "Past term" });
    expect(by["ORIENT"]).toMatchObject({ suggested: false, note: "Not a class?" });
    expect(by["OLD"].suggested).toBe(false);
    expect(found[0].suggested).toBe(true); // ticked ones first
  });

  it("adds the ticked ones as courses, sets the rest aside, and joins a same-code course", () => {
    const { db, a, b } = setup();
    const own = db
      .insert(courses)
      .values({ studentId: a, code: "ECON 1000", name: "Micro", term: "Fall 2026", termStartDate: "2026-09-01" })
      .returning()
      .get().id;
    offer(db, a, "CHEM201", { name: "Organic Chemistry I", startDate: "2026-09-02", termName: "Fall 2026" });
    offer(db, a, "ECON-1000-02", { name: "Microeconomics" });
    offer(db, a, "ORIENT", { name: "Orientation" });
    offer(db, b, "CHEM201", { name: "Not mine" });

    const linked = addFoundCourses(db, a, ["CHEM201", "ECON-1000-02"], NOW);
    expect(linked).toHaveLength(2);
    const mine = db.select().from(courses).where(eq(courses.studentId, a)).all();
    expect(mine.map((c) => c.code).sort()).toEqual(["CHEM 201", "ECON 1000"]);
    expect(mine.find((c) => c.id === own)!.canvasCourseId).toBe("ECON-1000-02");
    const chem = mine.find((c) => c.code === "CHEM 201")!;
    expect(db.select().from(semesters).where(eq(semesters.id, chem.semesterId!)).get()!.name).toBe("Fall 2026");
    expect(foundCourses(db, a, NOW)).toEqual([]); // the orientation shell is set aside, not offered again
    expect(db.select().from(courses).where(eq(courses.studentId, b)).all()).toHaveLength(0);
    expect(foundCourses(db, b, NOW)).toHaveLength(1);
  });
});

describe("setup progress", () => {
  it("resumes where it stopped, shows the bar after a skip, and goes away when finished", () => {
    const { db, a } = setup();
    const me = () => db.select().from(students).where(eq(students.id, a)).get()!;
    saveSetupStep(db, a, 3);
    saveSetupStep(db, a, 2); // going back doesn't lose progress
    expect(me().onboardingStep).toBe(3);
    expect(setupProgress(me())).toBeNull(); // still open
    pauseSetup(db, a, 3, NOW);
    expect(setupProgress(me())).toEqual({ done: 2, next: "Courses", total: 5 });
    reopenSetupFor(db, a);
    expect(me().onboardingDoneAt).toBeNull();
    finishSetup(db, a, NOW);
    expect(me().onboardingDoneAt).not.toBeNull();
    expect(setupProgress(me())).toBeNull();
  });

  it("shows no bar to accounts that never saw the five-step setup, or that closed it", () => {
    expect(setupProgress({ onboardingDoneAt: NOW, onboardingStep: 0, setupHidden: false })).toBeNull();
    expect(setupProgress({ onboardingDoneAt: NOW, onboardingStep: 2, setupHidden: true })).toBeNull();
  });
});

describe("matching a syllabus to a course", () => {
  const own = [
    { id: "1", code: "CHEM 201", name: "Organic Chemistry I" },
    { id: "2", code: "FIN 2000", name: "Intro to Finance" },
    { id: "3", code: "FIN 2001", name: "Intro to Finance" },
  ];
  it("matches by code, else by a unique title", () => {
    expect(matchCourse({ code: "CHEM-201-02", name: null }, own)).toBe("1");
    expect(matchCourse({ code: null, name: "organic chemistry i" }, own)).toBe("1");
    expect(matchCourse({ code: null, name: "Intro to Finance" }, own)).toBeNull(); // two courses share it
    expect(matchCourse({ code: "BIO 100", name: "Biology" }, own)).toBeNull();
  });
});

describe("summaries", () => {
  it("lists categories by weight and the drop rules", () => {
    expect(
      summarizeGrading("weighted", [
        { name: "Homework", weight: 30, dropLowest: 1 },
        { name: "Exams", weight: 50, dropLowest: 0 },
        { name: "Quizzes", weight: 20, dropLowest: 2 },
      ]),
    ).toBe("Exams 50% · Homework 30% · Quizzes 20% · drops lowest Homework · drops lowest 2 Quizzes");
    expect(summarizeGrading("weighted", [])).toBe("No grading breakdown found");
  });
});

describe("classmates' setups", () => {
  it("offers a shared setup at the same school and term, and applies it to that course only", () => {
    const { db, a, b } = setup();
    db.insert(accountProfiles).values({ studentId: a, school: "Babson College" }).run();
    db.insert(accountProfiles).values({ studentId: b, school: "Babson College" }).run();
    const sem = db.insert(semesters).values({ studentId: a, name: "Fall 2026", position: 0 }).returning().get().id;
    const chem = db
      .insert(courses)
      .values({ studentId: a, code: "CHEM 201", name: "Orgo", term: "", termStartDate: "2026-09-01", semesterId: sem })
      .returning()
      .get().id;
    const theirs = db
      .insert(courses)
      .values({ studentId: b, code: "CHEM 201", name: "Orgo", term: "Fall 2026", termStartDate: "2026-09-01" })
      .returning()
      .get().id;
    db.insert(sharedSyllabi)
      .values({
        school: "Babson",
        codeKey: "CHEM201",
        termKey: "fall 2026",
        confirmedCount: 3,
        setupJson: JSON.stringify({
          gradingMode: "weighted",
          categories: [
            { name: "Exams", weight: 60, dropLowest: 0 },
            { name: "Labs", weight: 40, dropLowest: 1 },
          ],
          useScale: false,
          gradeScale: [],
        }),
      })
      .run();

    const offers = classmateOffers(db, a);
    expect(offers).toEqual([
      { courseId: chem, code: "CHEM 201", summary: "Exams 60% · Labs 40% · drops lowest Labs", confirmed: 3 },
    ]);
    expect(applyClassmateSetup(db, a, theirs)).toBe(false); // not this student's course
    expect(applyClassmateSetup(db, a, chem)).toBe(true);
    const cats = db.select().from(gradingCategories).where(eq(gradingCategories.courseId, chem)).all();
    expect(cats.map((c) => [c.name, c.weight, c.dropLowest])).toEqual([
      ["Exams", 60, 0],
      ["Labs", 40, 1],
    ]);
    expect(classmateOffers(db, a)).toEqual([]); // set up now
    expect(db.select().from(gradingCategories).where(eq(gradingCategories.courseId, theirs)).all()).toHaveLength(0);
  });
});
