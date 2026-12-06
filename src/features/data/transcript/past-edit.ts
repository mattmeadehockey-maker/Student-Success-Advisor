/**
 * Entering past-semester information by hand: change a past course's grade, credits and note, add a course the
 * transcript is missing (in an existing or a new earlier semester), remove one added by hand, and start tracking a
 * past course's assignments. Plain functions over a database handle (no server-only, no UI) so the actions and the
 * tests share them. Rows touched here are marked `manual`, so uploading a newer transcript keeps what was typed.
 */

import { and, asc, desc, eq, max } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses, transcriptCourses, transcriptImports, transcriptTerms } from "@/shared/db/schema";
import { defaultCreditsEarned, gradeTypeFor } from "@/shared/gpa";
import { nextCourseColor } from "@/features/courses/syllabus/apply";
import { ensureSemester } from "@/shared/semesters/semesters";
import { linkTranscriptToApp } from "./match";
import { termKeyOf } from "./terms";
import { MAX_CREDITS_PER_COURSE } from "./draft";

import { PAST_NOTE_MAX } from "./past-limits";

export { PAST_NOTE_MAX };

export interface PastCourseInput {
  code: string;
  title: string;
  /** Blank for a course with no grade yet. */
  grade: string | null;
  credits: number;
  notes: string | null;
}

export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

const clean = (raw: unknown) =>
  String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** What the form sent, checked and tidied. Never trusts the browser: lengths, ranges and the grade's kind are all decided here. */
export function checkPastCourse(raw: {
  code?: unknown;
  title?: unknown;
  grade?: unknown;
  credits?: unknown;
  notes?: unknown;
}): Checked<PastCourseInput> {
  const code = clean(raw.code).toUpperCase();
  if (!code) return { ok: false, message: "Give the course a code, like ACC 1000." };
  if (code.length > 24) return { ok: false, message: "The code is too long (24 characters at most)." };
  const title = clean(raw.title);
  if (!title) return { ok: false, message: "Give the course a title." };
  if (title.length > 120) return { ok: false, message: "The title is too long (120 characters at most)." };
  const grade = clean(raw.grade);
  if (grade.length > 20) return { ok: false, message: "The grade is too long (20 characters at most)." };
  const creditsText = clean(raw.credits);
  const credits = creditsText === "" ? NaN : Number(creditsText);
  if (!Number.isFinite(credits) || credits < 0 || credits > MAX_CREDITS_PER_COURSE)
    return { ok: false, message: `Credits must be a number from 0 to ${MAX_CREDITS_PER_COURSE}.` };
  const notes = String(raw.notes ?? "").trim();
  if (notes.length > PAST_NOTE_MAX)
    return { ok: false, message: `The note is too long (${PAST_NOTE_MAX} characters at most).` };
  return { ok: true, value: { code, title, grade: grade || null, credits, notes: notes || null } };
}

/** The columns a grade and credits imply: its kind, credits earned, and no printed grade points (they would be stale). */
function gradeColumns(input: PastCourseInput) {
  const gradeType = gradeTypeFor(input.grade);
  return {
    grade: input.grade,
    gradeType,
    creditsAttempted: input.credits,
    creditsEarned: defaultCreditsEarned(gradeType, input.grade, input.credits),
    gradePoints: null,
  };
}

/**
 * Saves a past course's grade, credits and note. What was typed is the final word: a difference from the app that
 * was decided earlier ("keep the app's") is cleared, and the transcript's value (now yours) is kept. The code and
 * title change only for a course added by hand.
 */
export function updatePastCourse(db: Db, studentId: string, rowId: string, input: PastCourseInput): Checked<null> {
  const row = db
    .select()
    .from(transcriptCourses)
    .where(and(eq(transcriptCourses.id, rowId), eq(transcriptCourses.studentId, studentId)))
    .get();
  if (!row) return { ok: false, message: "Course not found." };
  const identity = row.manual ? { code: input.code, title: input.title } : {};
  db.update(transcriptCourses)
    .set({
      ...identity,
      ...gradeColumns(input),
      notes: input.notes,
      manual: true,
      gradeChoice: row.matchedCourseId ? "transcript" : null,
      gradeOverride: null,
      creditsChoice: row.matchedCourseId ? "transcript" : null,
      creditsOverride: null,
      decidedAt: row.matchedCourseId ? new Date() : null,
    })
    .where(eq(transcriptCourses.id, rowId))
    .run();
  linkTranscriptToApp(db, studentId);
  return { ok: true, value: null };
}

/** The import that owns the student's past terms; made (as "Entered by hand") when there is no transcript yet. */
function liveImportId(db: Db, studentId: string): string {
  const live = db
    .select({ id: transcriptImports.id })
    .from(transcriptImports)
    .where(and(eq(transcriptImports.studentId, studentId), eq(transcriptImports.status, "applied")))
    .orderBy(desc(transcriptImports.appliedAt))
    .get();
  if (live) return live.id;
  return db
    .insert(transcriptImports)
    .values({ studentId, fileName: "Entered by hand", status: "applied", appliedAt: new Date() })
    .returning({ id: transcriptImports.id })
    .get().id;
}

/** The student's past term with this name's season and year, made if it doesn't exist. */
function ensureTerm(db: Db, studentId: string, termName: string): string {
  const key = termKeyOf(termName);
  const terms = db.select().from(transcriptTerms).where(eq(transcriptTerms.studentId, studentId)).all();
  const found = terms.find((t) => (key ? t.termKey === key.key : t.name.toLowerCase() === termName.toLowerCase()));
  if (found) return found.id;
  return db
    .insert(transcriptTerms)
    .values({
      studentId,
      importId: liveImportId(db, studentId),
      name: termName,
      termKey: key?.key ?? null,
      sortKey: key?.sort ?? 0,
    })
    .returning({ id: transcriptTerms.id })
    .get().id;
}

/** Adds a course to a past semester (a new one is made when the name is new). The semester needs a season and a year. */
export function addPastCourse(db: Db, studentId: string, termName: string, input: PastCourseInput): Checked<string> {
  const name = clean(termName);
  if (!termKeyOf(name)) return { ok: false, message: "Name the semester with a season and a year, like Spring 2025." };
  if (name.length > 40) return { ok: false, message: "The semester name is too long (40 characters at most)." };
  const termId = ensureTerm(db, studentId, name);
  const clash = db
    .select({ code: transcriptCourses.code })
    .from(transcriptCourses)
    .where(eq(transcriptCourses.termId, termId))
    .all()
    .some(
      (c) => c.code.replace(/[^A-Z0-9]/gi, "").toUpperCase() === input.code.replace(/[^A-Z0-9]/gi, "").toUpperCase(),
    );
  if (clash) return { ok: false, message: `${input.code} is already in ${name}. Edit that course instead.` };
  const position =
    (db
      .select({ m: max(transcriptCourses.position) })
      .from(transcriptCourses)
      .where(eq(transcriptCourses.termId, termId))
      .get()?.m ?? -1) + 1;
  const id = db
    .insert(transcriptCourses)
    .values({
      studentId,
      termId,
      code: input.code,
      title: input.title,
      position,
      notes: input.notes,
      manual: true,
      ...gradeColumns(input),
    })
    .returning({ id: transcriptCourses.id })
    .get().id;
  linkTranscriptToApp(db, studentId);
  return { ok: true, value: id };
}

/** Removes a course that was added by hand (and its semester when that leaves it empty). A transcript's own rows stay. */
export function removePastCourse(db: Db, studentId: string, rowId: string): Checked<null> {
  const row = db
    .select()
    .from(transcriptCourses)
    .where(and(eq(transcriptCourses.id, rowId), eq(transcriptCourses.studentId, studentId)))
    .get();
  if (!row) return { ok: false, message: "Course not found." };
  if (!row.manual) return { ok: false, message: "Only a course you added yourself can be removed." };
  db.delete(transcriptCourses).where(eq(transcriptCourses.id, rowId)).run();
  const left = db
    .select({ id: transcriptCourses.id })
    .from(transcriptCourses)
    .where(eq(transcriptCourses.termId, row.termId))
    .get();
  if (!left) db.delete(transcriptTerms).where(eq(transcriptTerms.id, row.termId)).run();
  return { ok: true, value: null };
}

const START_MONTH_DAY: Record<string, string> = { winter: "01-02", spring: "01-15", summer: "05-20", fall: "08-25" };

/**
 * Makes a past course trackable: an app course in a semester of the same name, with the grade it finished with as
 * its target, linked to the transcript row so GPA keeps using the final grade. Assignments and scores are then
 * entered on the course's own page. A course that is already tracked is returned as it is.
 */
export function trackPastCourse(db: Db, studentId: string, rowId: string): Checked<string> {
  const found = db
    .select({ row: transcriptCourses, term: transcriptTerms })
    .from(transcriptCourses)
    .innerJoin(transcriptTerms, eq(transcriptTerms.id, transcriptCourses.termId))
    .where(and(eq(transcriptCourses.id, rowId), eq(transcriptCourses.studentId, studentId)))
    .get();
  if (!found) return { ok: false, message: "Course not found." };
  const { row, term } = found;
  if (row.matchedCourseId) return { ok: true, value: row.matchedCourseId };
  if (row.gradeType !== "letter" && row.gradeType !== "pass-fail")
    return { ok: false, message: "Only a course with a letter grade or pass/fail can track assignments." };
  const key = termKeyOf(term.name);
  if (!key) return { ok: false, message: "This semester's name needs a season and a year first." };

  const used = db.select({ color: courses.color }).from(courses).where(eq(courses.studentId, studentId)).all();
  const season = key.key.split("-")[1];
  const passFail = row.gradeType === "pass-fail";
  const courseId = db
    .insert(courses)
    .values({
      studentId,
      semesterId: ensureSemester(db, studentId, term.name),
      code: row.code,
      name: row.title,
      term: term.name,
      termStartDate: `${key.key.slice(0, 4)}-${START_MONTH_DAY[season]}`,
      gradedCredits: passFail ? null : Math.round(row.creditsAttempted),
      // The grade it finished with, so a finished course never reads as "below target".
      targetGrade: passFail ? "Pass" : (row.grade ?? "A"),
      color: nextCourseColor(used.map((u) => u.color)),
    })
    .returning({ id: courses.id })
    .get().id;
  linkTranscriptToApp(db, studentId);
  // The transcript's grade and credits stay the final word for GPA.
  db.update(transcriptCourses)
    .set({ gradeChoice: "transcript", creditsChoice: "transcript", decidedAt: new Date() })
    .where(eq(transcriptCourses.id, rowId))
    .run();
  return { ok: true, value: courseId };
}

/** The semesters (names) that already have past courses, newest first: what the "add a course" form offers. */
export function pastTermNames(db: Db, studentId: string): string[] {
  return db
    .select({ name: transcriptTerms.name })
    .from(transcriptTerms)
    .where(eq(transcriptTerms.studentId, studentId))
    .orderBy(desc(transcriptTerms.sortKey), asc(transcriptTerms.name))
    .all()
    .map((t) => t.name);
}

/** Saves the order the student dragged the past semesters into. False unless every id is one of their semesters, once. */
export function setPastTermOrder(db: Db, studentId: string, orderedIds: string[]): boolean {
  const own = db
    .select({ id: transcriptTerms.id })
    .from(transcriptTerms)
    .where(eq(transcriptTerms.studentId, studentId))
    .all();
  if (new Set(orderedIds).size !== orderedIds.length) return false;
  const ids = new Set(own.map((t) => t.id));
  if (!orderedIds.every((id) => ids.has(id))) return false;
  db.transaction((tx) => {
    orderedIds.forEach((id, position) => {
      tx.update(transcriptTerms)
        .set({ position })
        .where(and(eq(transcriptTerms.id, id), eq(transcriptTerms.studentId, studentId)))
        .run();
    });
  });
  return true;
}

/** Back to newest first. */
export function resetPastTermOrder(db: Db, studentId: string) {
  db.update(transcriptTerms).set({ position: null }).where(eq(transcriptTerms.studentId, studentId)).run();
}
