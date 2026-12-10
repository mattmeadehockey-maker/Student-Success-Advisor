import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { assignments, courses, students } from "@/shared/db/schema";
import { getProfile } from "./profile";
import {
  addManualCourse,
  currentTerm,
  markOnboarded,
  needsWizard,
  onboardingSummary,
  parseNewCourse,
  parseWelcome,
  saveWelcome,
} from "./onboarding";
import { chipStep, setupSteps } from "./setup";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

function setup() {
  const db = openDb(":memory:");
  const a = db.insert(students).values({ name: "A" }).returning().get().id;
  const b = db.insert(students).values({ name: "B" }).returning().get().id;
  return { db, a, b };
}

describe("needsWizard", () => {
  it("is for a new account that has not finished or skipped it, even once courses arrive", () => {
    expect(needsWizard({ onboardingDoneAt: null }, false)).toBe(true);
    expect(needsWizard({ onboardingDoneAt: new Date() }, false)).toBe(false);
    expect(needsWizard({ onboardingDoneAt: null }, true)).toBe(false);
  });
});

describe("welcome answers", () => {
  it("needs a first name and cleans the rest", () => {
    expect(parseWelcome(fd({ firstName: "  ", lastName: "Lee" }))).toMatchObject({ ok: false });
    const ok = parseWelcome(fd({ firstName: " Sam ", lastName: "Lee", school: "  State  U ", timezone: "Nope/Zone" }));
    expect(ok).toEqual({ ok: true, value: { firstName: "Sam", lastName: "Lee", school: "State U", timezone: null } });
  });

  it("saves the name, school and a real time zone for one student only", () => {
    const { db, a, b } = setup();
    const w = parseWelcome(fd({ firstName: "Sam", lastName: "Lee", school: "State U", timezone: "America/Chicago" }));
    if (!w.ok) throw new Error("expected ok");
    saveWelcome(db, a, w.value);
    const row = (id: string) =>
      db
        .select()
        .from(students)
        .all()
        .find((s) => s.id === id)!;
    expect(row(a)).toMatchObject({ name: "Sam Lee", firstName: "Sam", timezone: "America/Chicago", timezoneSet: true });
    expect(row(b)).toMatchObject({ name: "B", timezoneSet: false });
    expect(getProfile(db, a).school).toBe("State U");
    expect(getProfile(db, b).school).toBeNull();
  });
});

describe("marking the setup done", () => {
  it("is recorded once", () => {
    const { db, a } = setup();
    markOnboarded(db, a, new Date(1000));
    markOnboarded(db, a, new Date(2000));
    expect(
      db
        .select()
        .from(students)
        .all()
        .find((s) => s.id === a)!.onboardingDoneAt,
    ).toEqual(new Date(1000));
  });
});

describe("adding a course by hand", () => {
  it("needs a name and whole-number credits", () => {
    expect(parseNewCourse(fd({ name: "" }))).toMatchObject({ ok: false });
    expect(parseNewCourse(fd({ name: "Stats", credits: "2.5" }))).toMatchObject({ ok: false });
    expect(parseNewCourse(fd({ name: "Stats", credits: "3" }))).toEqual({
      ok: true,
      value: { name: "Stats", code: "Stats", credits: 3 },
    });
  });

  it("files it under the current term with its own colour, for that student only", () => {
    const { db, a, b } = setup();
    expect(currentTerm(new Date(2026, 8, 10)).term).toBe("Fall 2026");
    const now = new Date(2026, 8, 10);
    addManualCourse(db, a, { name: "Statistics", code: "STAT 210", credits: 3 }, now);
    addManualCourse(db, a, { name: "Chemistry", code: "CHEM 201", credits: null }, now);
    const mine = db
      .select()
      .from(courses)
      .all()
      .filter((c) => c.studentId === a);
    expect(mine).toHaveLength(2);
    expect(new Set(mine.map((c) => c.semesterId)).size).toBe(1);
    expect(new Set(mine.map((c) => c.color)).size).toBe(2);
    expect(onboardingSummary(db, a).courses.map((c) => c.code)).toEqual(["STAT 210", "CHEM 201"]);
    expect(onboardingSummary(db, b).courses).toEqual([]);
  });

  it("counts only the student's own due dates", () => {
    const { db, a, b } = setup();
    const ca = addManualCourse(db, a, { name: "A course", code: "A 1", credits: 3 });
    const cb = addManualCourse(db, b, { name: "B course", code: "B 1", credits: 3 });
    const add = (courseId: string, dueAt: Date | null) =>
      db
        .insert(assignments)
        .values({ courseId, title: "x", pointsPossible: 10, dueAt, status: "upcoming" } as never)
        .run();
    add(ca, new Date(1000));
    add(ca, null);
    add(cb, new Date(1000));
    expect(onboardingSummary(db, a).dueDates).toBe(1);
  });
});

describe("the Finish setup chip", () => {
  const steps = (over: Partial<Parameters<typeof setupSteps>[0]>) =>
    setupSteps({ timezoneSet: false, canvasConnected: false, geminiKeySet: false, syllabusCount: 0, ...over });

  it("suggests connecting first, then the Gemini key, then a syllabus, and never the time zone", () => {
    expect(chipStep(steps({}))?.key).toBe("canvas");
    expect(chipStep(steps({ canvasConnected: true }))).toMatchObject({ key: "syllabus", href: "/settings/ai" });
    expect(chipStep(steps({ canvasConnected: true, geminiKeySet: true }))).toMatchObject({
      href: "/settings/uploads",
    });
    expect(chipStep(steps({ canvasConnected: true, geminiKeySet: true, syllabusCount: 1 }))).toBeNull();
  });

  it("suggests the transcript last, until one is added", () => {
    const done = steps({ canvasConnected: true, geminiKeySet: true, syllabusCount: 1 });
    expect(chipStep(done, { transcriptAdded: false })?.key).toBe("transcript");
    expect(chipStep(done, { transcriptAdded: true })).toBeNull();
  });
});
