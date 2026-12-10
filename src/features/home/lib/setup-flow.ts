/**
 * The quick setup's working parts that touch the database: how far it got, classmates' setups for new courses, and
 * matching syllabi dropped all at once to the student's courses. No Next imports, so tests run it on an in-memory
 * database. Every function is scoped to one student.
 */

import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses, gradeScaleEntries, gradingCategories, semesters, sharedSyllabi, students } from "@/shared/db/schema";
import { courseCodeKey } from "@/features/data/canvas/links";
import { codeKey, termKey, SetupSchema, type SharedSetup } from "@/features/courses/syllabus/shared-setup-apply";
import { schoolsMatch, studentSchool } from "@/shared/knowledge/store";
import { normalizeTitle } from "@/shared/lib/text";
import { clampStep, SETUP_DONE } from "./setup-steps";

export { clampStep, SETUP_DONE, SETUP_STEPS, setupProgress } from "./setup-steps";

/** Remembers the screen to come back to. It only moves forward, so going back to look doesn't lose progress. */
export function saveSetupStep(db: Db, studentId: string, step: number): void {
  db.update(students)
    .set({ onboardingStep: sql`max(${students.onboardingStep}, ${clampStep(step)})` })
    .where(eq(students.id, studentId))
    .run();
}

/** "Skip for now": the setup closes but stays unfinished, so Home offers to carry on. */
export function pauseSetup(db: Db, studentId: string, step: number, at = new Date()): void {
  saveSetupStep(db, studentId, step);
  db.update(students)
    .set({ onboardingDoneAt: at })
    .where(and(eq(students.id, studentId), sql`${students.onboardingDoneAt} is null`))
    .run();
}

/** Finished: no bar on Home afterwards. */
export function finishSetup(db: Db, studentId: string, at = new Date()): void {
  db.update(students).set({ onboardingStep: SETUP_DONE }).where(eq(students.id, studentId)).run();
  pauseSetup(db, studentId, SETUP_DONE, at);
}

/** Settings → You → Re-open setup, and the bar's Continue: the setup shows again on Home. */
export function reopenSetupFor(db: Db, studentId: string): void {
  db.update(students).set({ onboardingDoneAt: null, setupHidden: false }).where(eq(students.id, studentId)).run();
}

// ---------------------------------------------------------------------------
// Summaries

/** "Exams 40% · Homework 30% · drops lowest 2 Quizzes", for a card the student can check at a glance. */
export function summarizeGrading(
  mode: "weighted" | "points",
  categories: { name: string; weight: number | null; dropLowest: number }[],
): string {
  const cats = categories.filter((c) => c.name.trim());
  if (cats.length === 0) return "No grading breakdown found";
  const parts = cats
    .slice()
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))
    .map((c) => (mode === "weighted" && c.weight != null ? `${c.name} ${Math.round(c.weight * 10) / 10}%` : c.name));
  const drops = cats
    .filter((c) => c.dropLowest > 0)
    .map((c) => `drops lowest ${c.dropLowest === 1 ? "" : `${c.dropLowest} `}${c.name}`);
  return [...parts, ...drops].join(" · ") + (mode === "points" ? " (total points)" : "");
}

// ---------------------------------------------------------------------------
// Matching a syllabus to a course

/** The student's course a syllabus is for: the same course code, else the same title. Null unless exactly one. */
export function matchCourse(
  read: { code: string | null; name: string | null },
  own: { id: string; code: string; name: string }[],
): string | null {
  const key = courseCodeKey(read.code ?? "");
  if (key) {
    const hits = own.filter((c) => courseCodeKey(c.code) === key);
    if (hits.length === 1) return hits[0].id;
  }
  const title = normalizeTitle(read.name ?? "");
  if (title) {
    const hits = own.filter((c) => normalizeTitle(c.name) === title);
    if (hits.length === 1) return hits[0].id;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Classmates' setups

interface CourseForOffer {
  id: string;
  code: string;
  term: string;
  semesterName: string | null;
}

function sharedFor(db: Db, school: string, c: CourseForOffer): { setup: SharedSetup; confirmed: number } | null {
  const code = codeKey(c.code);
  const terms = [c.term, c.semesterName].filter((t): t is string => !!t?.trim()).map(termKey);
  if (!code || terms.length === 0) return null;
  const rows = db.select().from(sharedSyllabi).where(eq(sharedSyllabi.codeKey, code)).all();
  const row = rows.find((r) => terms.includes(r.termKey) && schoolsMatch(r.school, school));
  if (!row) return null;
  try {
    return { setup: SetupSchema.parse(JSON.parse(row.setupJson)), confirmed: row.confirmedCount };
  } catch {
    return null;
  }
}

export interface ClassmateOffer {
  courseId: string;
  code: string;
  summary: string;
  confirmed: number;
}

/** For each course with no grading breakdown yet: a setup classmates at the same school shared for it, if any. */
export function classmateOffers(db: Db, studentId: string): ClassmateOffer[] {
  const school = studentSchool(db, studentId);
  if (!school) return [];
  const rows = db
    .select({ id: courses.id, code: courses.code, term: courses.term, semesterName: semesters.name })
    .from(courses)
    .leftJoin(semesters, eq(semesters.id, courses.semesterId))
    .where(eq(courses.studentId, studentId))
    .all();
  const offers: ClassmateOffer[] = [];
  for (const c of rows) {
    const weighted = db
      .select({ x: sql`1` })
      .from(gradingCategories)
      .where(and(eq(gradingCategories.courseId, c.id), sql`${gradingCategories.weight} > 0`))
      .limit(1)
      .get();
    if (weighted) continue;
    const shared = sharedFor(db, school, c);
    if (shared)
      offers.push({
        courseId: c.id,
        code: c.code,
        summary: summarizeGrading(shared.setup.gradingMode, shared.setup.categories),
        confirmed: shared.confirmed,
      });
  }
  return offers;
}

/**
 * Uses a classmate's setup for one course: its grading mode, categories (matched by name; missing ones added) and,
 * when it has one, its letter cutoffs. False when there is no offer for that course any more.
 */
export function applyClassmateSetup(db: Db, studentId: string, courseId: string): boolean {
  const school = studentSchool(db, studentId);
  const c = db
    .select({ id: courses.id, code: courses.code, term: courses.term, semesterName: semesters.name })
    .from(courses)
    .leftJoin(semesters, eq(semesters.id, courses.semesterId))
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
  if (!school || !c) return false;
  const shared = sharedFor(db, school, c);
  if (!shared) return false;
  const { setup } = shared;
  db.transaction((tx) => {
    tx.update(courses).set({ gradingMode: setup.gradingMode }).where(eq(courses.id, courseId)).run();
    const existing = tx.select().from(gradingCategories).where(eq(gradingCategories.courseId, courseId)).all();
    let position = existing.reduce((m, e) => Math.max(m, e.position + 1), 0);
    for (const cat of setup.categories) {
      const hit = existing.find((e) => normalizeTitle(e.name) === normalizeTitle(cat.name));
      if (hit)
        tx.update(gradingCategories)
          .set({ weight: cat.weight ?? 0, dropLowest: cat.dropLowest })
          .where(eq(gradingCategories.id, hit.id))
          .run();
      else
        tx.insert(gradingCategories)
          .values({
            courseId,
            name: cat.name,
            weight: cat.weight ?? 0,
            dropLowest: cat.dropLowest,
            position: position++,
          })
          .run();
    }
    if (setup.useScale && setup.gradeScale.length > 0) {
      tx.delete(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).run();
      for (const g of setup.gradeScale)
        tx.insert(gradeScaleEntries).values({ courseId, letter: g.letter, minPercent: g.minPercent }).run();
    }
  });
  return true;
}
