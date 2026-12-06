import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { courses, students, transcriptCourses, transcriptImports } from "@/shared/db/schema";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { applyTranscriptDraft } from "./apply";
import { crossCheckRow, sameLetter, type CheckInput } from "./crosscheck";
import { extractionToDraft } from "./draft";
import { linkTranscriptToApp, matchAppCourse } from "./match";
import { fakeExtraction } from "./test-fixtures";

const scale = DEFAULT_SCALE_ROWS;
const row = (over: Partial<CheckInput> = {}): CheckInput => ({
  gradeType: "letter",
  grade: "A-",
  creditsAttempted: 4,
  gradeChoice: null,
  creditsChoice: null,
  ...over,
});

describe("crossCheckRow", () => {
  it("is quiet when the grade and credits agree, and treats A+ like A", () => {
    expect(crossCheckRow(row(), { letter: "A-", gradedCredits: 4 }, scale)).toMatchObject({
      grade: null,
      credits: null,
      open: 0,
    });
    expect(sameLetter("A+", "A", scale)).toBe(true);
    expect(sameLetter("A", "A-", scale)).toBe(false);
  });

  it("warns about a different final grade and different credits, each undecided", () => {
    const c = crossCheckRow(row(), { letter: "B+", gradedCredits: 3 }, scale);
    expect(c.grade).toEqual({ transcript: "A-", app: "B+", choice: null });
    expect(c.credits).toEqual({ transcript: "4", app: "3", choice: null });
    expect(c.open).toBe(2);
  });

  it("counts a decision: keeping the transcript's value is checked, the app's is an override", () => {
    const c = crossCheckRow(
      row({ gradeChoice: "transcript", creditsChoice: "app" }),
      { letter: "B", gradedCredits: 3 },
      scale,
    );
    expect(c).toMatchObject({ open: 0, overridden: 1 });
  });

  it("compares nothing for a course still in progress, and no letter for pass/fail, a withdrawal or an unset app grade", () => {
    expect(
      crossCheckRow(row({ gradeType: "in-progress", grade: null }), { letter: "C", gradedCredits: 1 }, scale).open,
    ).toBe(0);
    expect(
      crossCheckRow(row({ gradeType: "pass-fail", grade: "P" }), { letter: "C", gradedCredits: 4 }, scale).grade,
    ).toBeNull();
    expect(
      crossCheckRow(row({ gradeType: "withdrawal", grade: "W" }), { letter: "C", gradedCredits: 1 }, scale).open,
    ).toBe(0);
    expect(crossCheckRow(row(), { letter: null, gradedCredits: null }, scale).open).toBe(0);
  });
});

describe("matching a transcript row to an app course", () => {
  const app = [
    { id: "1", code: "FIN 3520", term: "Fall 2026", semesterName: "Fall 2026" },
    { id: "2", code: "ACC 1000", term: "Spring 2024", semesterName: "My Spring" },
  ];
  it("needs the same term and the same official code", () => {
    expect(matchAppCourse("2026-fall", "fin3520", app)?.id).toBe("1");
    expect(matchAppCourse("2024-spring", "ACC 1000", app)?.id).toBe("2");
    expect(matchAppCourse("2025-spring", "ACC 1000", app)).toBeNull();
    expect(matchAppCourse(null, "ACC 1000", app)).toBeNull();
  });
  it("uses the semester's name when the course's own term text has no season", () => {
    expect(
      matchAppCourse("2026-fall", "X 1", [{ id: "9", code: "X 1", term: "Term 1", semesterName: "Fall 2026" }])?.id,
    ).toBe("9");
  });
  it("never guesses between two candidates", () => {
    const two = [...app, { id: "3", code: "FIN3520", term: "Fall 2026", semesterName: null }];
    expect(matchAppCourse("2026-fall", "FIN 3520", two)).toBeNull();
  });
});

describe("linkTranscriptToApp", () => {
  it("links by term and official code, never by display name, and clears a link that no longer holds", () => {
    const db = openDb(":memory:");
    const s = db.insert(students).values({ name: "S" }).returning().get();
    const imp = db.insert(transcriptImports).values({ studentId: s.id, status: "ready" }).returning().get();
    applyTranscriptDraft(db, { studentId: s.id, importId: imp.id, draft: extractionToDraft(fakeExtraction()) });

    const base = { studentId: s.id, termStartDate: "2026-08-30", name: "N" };
    // FIN 3520 is the current course; its display name is another course's code and must not match anything.
    const fin = db
      .insert(courses)
      .values({ ...base, code: "FIN 3520", term: "Fall 2026", displayName: "ACC 1000" })
      .returning()
      .get();
    const past = db
      .insert(courses)
      .values({ ...base, code: "acc1000", term: "Spring 2024" })
      .returning()
      .get();

    expect(linkTranscriptToApp(db, s.id)).toBe(2);
    const linked = db
      .select()
      .from(transcriptCourses)
      .all()
      .filter((r) => r.matchedCourseId);
    expect(linked.map((r) => [r.code, r.matchedCourseId])).toEqual(
      expect.arrayContaining([
        ["FIN 3520", fin.id],
        ["ACC 1000", past.id],
      ]),
    );
    // The display name "ACC 1000" on the Fall 2026 course did not link the Spring 2024 transcript row to it.
    expect(linked.find((r) => r.code === "ACC 1000")!.matchedCourseId).toBe(past.id);

    db.update(courses).set({ code: "ACC 9999" }).where(eq(courses.id, past.id)).run();
    expect(linkTranscriptToApp(db, s.id)).toBe(1);
  });
});
