import { describe, expect, it } from "vitest";
import { openDb, type Db } from "@/shared/db/connection";
import { courses, gradingCategories, students, syllabusDocs } from "@/shared/db/schema";
import { isProvisional, provisionalCourseIds } from "./provisional";

function seed(
  db: Db,
  studentId: string,
  label: string,
  o: { canvas: boolean; cats: (string | null)[]; syllabus?: string },
) {
  const c = db
    .insert(courses)
    .values({
      studentId,
      name: label,
      code: label,
      term: "Fall",
      termStartDate: "2026-09-01",
      canvasCourseId: o.canvas ? `cv-${label}` : null,
    })
    .returning()
    .get();
  o.cats.forEach((g, i) =>
    db
      .insert(gradingCategories)
      .values({ courseId: c.id, name: `Cat ${i}`, weight: 50, position: i, canvasGroupId: g })
      .run(),
  );
  if (o.syllabus)
    db.insert(syllabusDocs)
      .values({ studentId, courseId: c.id, filePath: "x.pdf", status: o.syllabus as "confirmed" })
      .run();
  return c.id;
}

describe("courses graded only from Canvas's groups", () => {
  it("flags a Canvas course whose categories all came from Canvas and that has no confirmed syllabus", () => {
    const db = openDb(":memory:");
    const s = db.insert(students).values({ name: "A", firstName: "A" }).returning().get();
    const fromCanvas = seed(db, s.id, "CANVAS", { canvas: true, cats: ["g1", "g2"] });
    const withSyllabus = seed(db, s.id, "SYLL", { canvas: true, cats: ["g1"], syllabus: "confirmed" });
    const pending = seed(db, s.id, "PENDING", { canvas: true, cats: ["g1"], syllabus: "ready" });
    const byHand = seed(db, s.id, "HAND", { canvas: true, cats: ["g1", null] });
    const manual = seed(db, s.id, "MANUAL", { canvas: false, cats: [null, null] });
    const noCats = seed(db, s.id, "EMPTY", { canvas: true, cats: [] });
    const got = provisionalCourseIds(db, s.id);
    expect(got.has(fromCanvas)).toBe(true);
    expect(got.has(pending)).toBe(true); // uploaded but not confirmed: still provisional
    for (const id of [withSyllabus, byHand, manual, noCats]) expect(got.has(id)).toBe(false);
    expect(isProvisional(db, s.id, fromCanvas)).toBe(true);
    expect(isProvisional(db, s.id, withSyllabus)).toBe(false);
  });

  it("only looks at the student's own courses", () => {
    const db = openDb(":memory:");
    const a = db.insert(students).values({ name: "A", firstName: "A" }).returning().get();
    const b = db.insert(students).values({ name: "B", firstName: "B" }).returning().get();
    const theirs = seed(db, b.id, "THEIRS", { canvas: true, cats: ["g1"] });
    expect(provisionalCourseIds(db, a.id).has(theirs)).toBe(false);
    expect(provisionalCourseIds(db, b.id).has(theirs)).toBe(true);
  });

  it("is empty when nobody has a Canvas course", () => {
    expect(provisionalCourseIds(openDb(":memory:"), "nobody").size).toBe(0);
  });
});
