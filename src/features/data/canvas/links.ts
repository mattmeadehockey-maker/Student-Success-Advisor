/**
 * Linking Canvas courses to local ones. A link is courses.canvasCourseId;
 * canvas_courses only remembers what Canvas offered and whether it's ignored.
 */

import { and, eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { canvasCourses, courses, reviewItems, students } from "@/shared/db/schema";
import { ensureSemester, semesterLabel } from "@/shared/semesters/semesters";
import { nextCourseColor } from "@/features/courses/syllabus/apply";
import { ymdInTz } from "@/shared/lib/dates";

/**
 * Subject + number inside a course code: "CHEM-201-01" → CHEM 201,
 * "2026Fall-MKT2000-01" → MKT 2000. The subject must start after a non-letter
 * and the number must end the token, so a term prefix like "2026Fall" isn't
 * mistaken for it.
 */
function subjectNumber(code: string): { subject: string; number: string } | null {
  const m = code.match(/(?:^|[^a-z])([a-z]{2,5})[\s\-_.]*(\d{2,4}[a-z]?)(?![a-z\d])/i);
  return m ? { subject: m[1].toUpperCase(), number: m[2].toUpperCase() } : null;
}

/** "CHEM-201-01", "Chem 201 (Fall)" and "CHEM 201" all reduce to "chem201". */
export function courseCodeKey(code: string | null | undefined): string {
  if (!code) return "";
  const sn = subjectNumber(code);
  return sn ? (sn.subject + sn.number).toLowerCase() : code.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * A readable code and name for a course created from Canvas. Schools often
 * prefix both with the term and section ("2026Fall-MKT2000-01",
 * "2026F-01:PRINCIPLES OF MARKETING"); keep the subject + number and drop the
 * prefix. Falls back to Canvas's own text.
 */
export function displayCourse(courseCode: string | null, name: string): { code: string; name: string } {
  const raw = courseCode?.trim() || name.trim();
  const sn = subjectNumber(raw);
  const code = sn ? `${sn.subject} ${sn.number}` : raw;
  const cleanName = name.replace(/^[^\s:]*\d[^\s:]*:\s*/, "").trim() || name.trim();
  return { code, name: cleanName };
}

/** The unlinked local course whose code matches, if exactly one does. */
export function suggestLink(
  canvas: { courseCode: string | null; name: string },
  local: { id: string; code: string; canvasCourseId: string | null }[],
): string | null {
  const key = courseCodeKey(canvas.courseCode) || courseCodeKey(canvas.name);
  if (!key) return null;
  const hits = local.filter((l) => !l.canvasCourseId && courseCodeKey(l.code) === key);
  return hits.length === 1 ? hits[0].id : null;
}

export type LinkTarget = { kind: "course"; courseId: string } | { kind: "new" } | { kind: "ignore" } | { kind: "none" };

/**
 * Applies a link choice. Returns the local course id now linked (so the caller
 * can sync it), or null. Unlinking clears the course's open Canvas review items.
 */
export function setCanvasLink(
  db: Db,
  input: { studentId: string; canvasCourseId: string; target: LinkTarget; now?: Date },
): string | null {
  const { studentId, canvasCourseId, target } = input;
  const cc = db
    .select()
    .from(canvasCourses)
    .where(and(eq(canvasCourses.studentId, studentId), eq(canvasCourses.canvasCourseId, canvasCourseId)))
    .get();
  if (!cc) throw new Error("That Canvas course wasn't found. Sync first.");

  return db.transaction((tx) => {
    // Whatever was linked to this Canvas course before is unlinked first.
    const previous = tx
      .select({ id: courses.id })
      .from(courses)
      .where(and(eq(courses.studentId, studentId), eq(courses.canvasCourseId, canvasCourseId)))
      .all();
    for (const p of previous) {
      if (target.kind === "course" && p.id === target.courseId) continue;
      tx.update(courses)
        .set({ canvasCourseId: null, canvasCurrentScore: null, canvasScoreSyncedAt: null })
        .where(eq(courses.id, p.id))
        .run();
      tx.delete(reviewItems)
        .where(and(eq(reviewItems.courseId, p.id), eq(reviewItems.studentId, studentId)))
        .run();
    }
    tx.update(canvasCourses)
      .set({ ignored: target.kind === "ignore" })
      .where(eq(canvasCourses.id, cc.id))
      .run();

    if (target.kind === "course") {
      const local = tx
        .select({ id: courses.id, canvasCourseId: courses.canvasCourseId })
        .from(courses)
        .where(and(eq(courses.id, target.courseId), eq(courses.studentId, studentId)))
        .get();
      if (!local) throw new Error("Course not found.");
      if (local.canvasCourseId && local.canvasCourseId !== canvasCourseId) {
        throw new Error("That course is already linked to another Canvas course. Unlink it first.");
      }
      tx.update(courses).set({ canvasCourseId }).where(eq(courses.id, local.id)).run();
      return local.id;
    }

    if (target.kind === "new") {
      const student = tx.select({ timezone: students.timezone }).from(students).where(eq(students.id, studentId)).get();
      const used = tx.select({ color: courses.color }).from(courses).where(eq(courses.studentId, studentId)).all();
      const startDate = cc.startDate ?? ymdInTz(input.now ?? new Date(), student?.timezone ?? "UTC");
      const id = tx
        .insert(courses)
        .values({
          studentId,
          semesterId: ensureSemester(tx, studentId, semesterLabel(cc.termName ?? "", startDate)),
          ...displayCourse(cc.courseCode, cc.name),
          term: cc.termName ?? "",
          termStartDate: startDate,
          canvasCourseId,
          color: nextCourseColor(used.map((u) => u.color)),
        })
        .returning({ id: courses.id })
        .get().id;
      return id; // no scale rows = the default +/- scale
    }
    return null;
  });
}
