import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { courses, students, transcriptCourses, transcriptImports, transcriptTerms } from "@/shared/db/schema";
import { applyTranscriptDraft } from "./apply";
import { extractionToDraft } from "./draft";
import {
  addPastCourse,
  checkPastCourse,
  removePastCourse,
  resetPastTermOrder,
  setPastTermOrder,
  trackPastCourse,
  updatePastCourse,
} from "./past-edit";
import { fakeExtraction } from "./test-fixtures";

function setup() {
  const db = openDb(":memory:");
  const s = db.insert(students).values({ name: "S" }).returning().get();
  const imp = () => db.insert(transcriptImports).values({ studentId: s.id, status: "ready" }).returning().get();
  return { db, studentId: s.id, imp };
}
const input = (over: Record<string, unknown> = {}) => {
  const r = checkPastCourse({ code: "acc 1000", title: "Intro", grade: "B+", credits: "4", notes: "", ...over });
  if (!r.ok) throw new Error(r.message);
  return r.value;
};

describe("checkPastCourse", () => {
  it("tidies what was typed", () => {
    expect(input({ code: "  acc   1000 ", notes: "  Prof. Lee  " })).toEqual({
      code: "ACC 1000",
      title: "Intro",
      grade: "B+",
      credits: 4,
      notes: "Prof. Lee",
    });
    expect(input({ grade: "" }).grade).toBeNull();
  });
  it("refuses a missing code or title, odd credits and an over-long note", () => {
    expect(checkPastCourse({ code: "", title: "x", grade: "A", credits: "4" }).ok).toBe(false);
    expect(checkPastCourse({ code: "A 1", title: "", grade: "A", credits: "4" }).ok).toBe(false);
    expect(checkPastCourse({ code: "A 1", title: "x", grade: "A", credits: "" }).ok).toBe(false);
    expect(checkPastCourse({ code: "A 1", title: "x", grade: "A", credits: "-1" }).ok).toBe(false);
    expect(checkPastCourse({ code: "A 1", title: "x", grade: "A", credits: "31" }).ok).toBe(false);
    expect(checkPastCourse({ code: "A 1", title: "x", grade: "A", credits: "4", notes: "n".repeat(601) }).ok).toBe(
      false,
    );
  });
});

describe("hand entry on past courses", () => {
  it("adds a course to a new semester with no transcript at all, working out its grade type and credits earned", () => {
    const { db, studentId } = setup();
    expect(addPastCourse(db, studentId, "Spring 2025", input({ grade: "P", code: "PE 100" })).ok).toBe(true);
    expect(addPastCourse(db, studentId, "Spring 2025", input({ grade: "W", code: "PE 200" })).ok).toBe(true);
    const rows = db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, studentId)).all();
    expect(rows.find((r) => r.code === "PE 100")).toMatchObject({
      gradeType: "pass-fail",
      creditsEarned: 4,
      manual: true,
    });
    expect(rows.find((r) => r.code === "PE 200")).toMatchObject({ gradeType: "withdrawal", creditsEarned: 0 });
    // One semester, one "entered by hand" import.
    expect(db.select().from(transcriptTerms).all()).toHaveLength(1);
    expect(db.select().from(transcriptImports).all()).toMatchObject([
      { fileName: "Entered by hand", status: "applied" },
    ]);
  });

  it("needs a season and a year, and refuses the same code twice in a semester", () => {
    const { db, studentId } = setup();
    expect(addPastCourse(db, studentId, "Last term", input()).ok).toBe(false);
    expect(addPastCourse(db, studentId, "Fall 2024", input()).ok).toBe(true);
    expect(addPastCourse(db, studentId, "fall 2024", input({ code: "ACC-1000" }))).toMatchObject({ ok: false });
  });

  it("changes a transcript course's grade and credits and clears an earlier keep-the-app decision", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    const row = db.select().from(transcriptCourses).where(eq(transcriptCourses.code, "ACC 1000")).get()!;
    db.update(transcriptCourses)
      .set({ gradeChoice: "app", gradeOverride: "B" })
      .where(eq(transcriptCourses.id, row.id))
      .run();
    expect(
      updatePastCourse(db, studentId, row.id, input({ code: "IGNORED", grade: "A-", credits: "3", notes: "Good" })).ok,
    ).toBe(true);
    const after = db.select().from(transcriptCourses).where(eq(transcriptCourses.id, row.id)).get()!;
    expect(after).toMatchObject({
      code: "ACC 1000", // a transcript course keeps its code and title
      grade: "A-",
      creditsAttempted: 3,
      creditsEarned: 3,
      notes: "Good",
      manual: true,
      gradePoints: null,
      gradeOverride: null,
    });
  });

  it("refuses another student's course", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    const row = db.select().from(transcriptCourses).get()!;
    const other = db.insert(students).values({ name: "Other" }).returning().get();
    expect(updatePastCourse(db, other.id, row.id, input())).toMatchObject({ ok: false });
    expect(removePastCourse(db, other.id, row.id)).toMatchObject({ ok: false });
    expect(trackPastCourse(db, other.id, row.id)).toMatchObject({ ok: false });
  });

  it("removes only what was added by hand, and its semester when that empties it", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    const printed = db.select().from(transcriptCourses).get()!;
    expect(removePastCourse(db, studentId, printed.id)).toMatchObject({ ok: false });
    const added = addPastCourse(db, studentId, "Spring 2020", input());
    if (!added.ok) throw new Error(added.message);
    expect(removePastCourse(db, studentId, added.value).ok).toBe(true);
    expect(db.select().from(transcriptTerms).where(eq(transcriptTerms.termKey, "2020-spring")).all()).toHaveLength(0);
  });

  it("keeps hand-entered courses and notes when a newer transcript is applied", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    expect(addPastCourse(db, studentId, "Spring 2020", input({ code: "HIS 100", notes: "Mine" })).ok).toBe(true);
    const printed = db.select().from(transcriptCourses).where(eq(transcriptCourses.code, "ACC 1000")).get()!;
    updatePastCourse(db, studentId, printed.id, input({ notes: "Great prof" }));

    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    const rows = db.select().from(transcriptCourses).where(eq(transcriptCourses.studentId, studentId)).all();
    expect(rows.find((r) => r.code === "HIS 100")).toMatchObject({ manual: true, notes: "Mine" });
    expect(rows.find((r) => r.code === "ACC 1000")?.notes).toBe("Great prof");
    expect(db.select().from(transcriptTerms).where(eq(transcriptTerms.termKey, "2020-spring")).all()).toHaveLength(1);
  });

  it("starts tracking a past course: an app course in a semester of that name, linked, final grade kept", () => {
    const { db, studentId } = setup();
    const added = addPastCourse(db, studentId, "Fall 2024", input({ code: "FIN 2000", grade: "A-" }));
    if (!added.ok) throw new Error(added.message);
    const tracked = trackPastCourse(db, studentId, added.value);
    if (!tracked.ok) throw new Error(tracked.message);
    const course = db.select().from(courses).where(eq(courses.id, tracked.value)).get()!;
    expect(course).toMatchObject({
      code: "FIN 2000",
      term: "Fall 2024",
      targetGrade: "A-",
      gradedCredits: 4,
      termStartDate: "2024-08-25",
    });
    const row = db.select().from(transcriptCourses).where(eq(transcriptCourses.id, added.value)).get()!;
    expect(row).toMatchObject({
      matchedCourseId: tracked.value,
      gradeChoice: "transcript",
      creditsChoice: "transcript",
    });
    // Doing it again opens the same course instead of making a second one.
    expect(trackPastCourse(db, studentId, added.value)).toEqual({ ok: true, value: tracked.value });
    expect(db.select().from(courses).all()).toHaveLength(1);
  });

  it("won't track a withdrawal", () => {
    const { db, studentId } = setup();
    const added = addPastCourse(db, studentId, "Fall 2024", input({ grade: "W" }));
    if (!added.ok) throw new Error(added.message);
    expect(trackPastCourse(db, studentId, added.value)).toMatchObject({ ok: false });
  });

  it("saves a dragged order of semesters, keeps it through a new transcript, and resets", () => {
    const { db, studentId, imp } = setup();
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    const terms = () => db.select().from(transcriptTerms).where(eq(transcriptTerms.studentId, studentId)).all();
    const ids = terms().map((t) => t.id);
    const reversed = [...ids].reverse();
    expect(setPastTermOrder(db, studentId, reversed)).toBe(true);
    expect(setPastTermOrder(db, studentId, [ids[0], ids[0]])).toBe(false);
    expect(setPastTermOrder(db, studentId, ["not-mine"])).toBe(false);
    const keyAtTop = terms().find((t) => t.position === 0)!.termKey;
    applyTranscriptDraft(db, { studentId, importId: imp().id, draft: extractionToDraft(fakeExtraction()) });
    expect(terms().find((t) => t.position === 0)?.termKey).toBe(keyAtTop);
    resetPastTermOrder(db, studentId);
    expect(terms().every((t) => t.position === null)).toBe(true);
  });
});
