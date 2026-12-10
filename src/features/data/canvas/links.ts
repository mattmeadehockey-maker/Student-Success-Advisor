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

/** Course-site entries that are usually not a class: orientation shells, sandboxes, advising pages. */
const NOT_A_CLASS =
  /orientation|sandbox|training|advis|resource|template|library|community|club|help desk|tutorial|test course/i;

export interface FoundCourse {
  canvasCourseId: string;
  code: string;
  name: string;
  /** "Fall 2026", "Past term" or "Not a class?": shown beside the box. */
  note: string;
  /** Ticked to start with: looks like a class this term. */
  suggested: boolean;
  /** The student's own course this one would join (same course code), if any. */
  joinsCourseId: string | null;
}

/** Whether a found course looks like a class running now (its start date, else the year in its term or code). */
function looksCurrent(
  cc: { name: string; courseCode: string | null; termName: string | null; startDate: string | null; lastSeenAt: Date },
  now: Date,
): { current: boolean; note: string } {
  if (NOT_A_CLASS.test(`${cc.name} ${cc.courseCode ?? ""} ${cc.termName ?? ""}`))
    return { current: false, note: "Not a class?" };
  const day = 86_400_000;
  // A feed only mentions a course while it has events; one not seen for a month is over.
  if (now.getTime() - cc.lastSeenAt.getTime() > 30 * day) return { current: false, note: "Past term" };
  if (cc.startDate) {
    const start = Date.parse(`${cc.startDate}T00:00:00Z`);
    const current = start <= now.getTime() + 45 * day && start >= now.getTime() - 150 * day;
    return { current, note: current ? semesterLabel(cc.termName ?? "", cc.startDate) : "Past term" };
  }
  const years = `${cc.termName ?? ""} ${cc.courseCode ?? ""} ${cc.name}`.match(/20\d\d/g);
  if (years && Math.max(...years.map(Number)) < now.getUTCFullYear() - (now.getUTCMonth() < 6 ? 1 : 0))
    return { current: false, note: "Past term" };
  return { current: true, note: cc.termName?.trim() || "This term" };
}

/** Courses the course site offered that aren't linked, ignored or already one of the student's courses. */
export function foundCourses(db: Db, studentId: string, now = new Date()): FoundCourse[] {
  const local = db
    .select({ id: courses.id, code: courses.code, canvasCourseId: courses.canvasCourseId })
    .from(courses)
    .where(eq(courses.studentId, studentId))
    .all();
  const linked = new Set(local.map((l) => l.canvasCourseId).filter(Boolean));
  return db
    .select()
    .from(canvasCourses)
    .where(and(eq(canvasCourses.studentId, studentId), eq(canvasCourses.ignored, false)))
    .all()
    .filter((cc) => !linked.has(cc.canvasCourseId))
    .map((cc) => {
      const shown = displayCourse(cc.courseCode, cc.name);
      const { current, note } = looksCurrent(cc, now);
      return {
        canvasCourseId: cc.canvasCourseId,
        code: shown.code,
        name: shown.name === shown.code ? "" : shown.name,
        note,
        suggested: current,
        joinsCourseId: suggestLink(cc, local),
      };
    })
    .sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.code.localeCompare(b.code));
}

/**
 * Turns the ticked found courses into courses (joining a same-code course the student already has) and sets the rest
 * aside, so they stop being offered. Returns the ids of the courses now linked, for syncing.
 */
export function addFoundCourses(db: Db, studentId: string, keep: string[], now = new Date()): string[] {
  const wanted = new Set(keep);
  const ids: string[] = [];
  for (const f of foundCourses(db, studentId, now)) {
    const target: LinkTarget = !wanted.has(f.canvasCourseId)
      ? { kind: "ignore" }
      : f.joinsCourseId
        ? { kind: "course", courseId: f.joinsCourseId }
        : { kind: "new" };
    const id = setCanvasLink(db, { studentId, canvasCourseId: f.canvasCourseId, target, now });
    if (id) ids.push(id);
  }
  return ids;
}
