/**
 * Writes a confirmed syllabus draft into the course tables, in one
 * transaction.
 *
 * - New course: created with the draft's details and the next unused color.
 * - Existing course: term start, instructor and grading mode are updated;
 *   categories with the same name are updated, others added; nothing the
 *   course already has is deleted. Assignments, key dates and rules that
 *   already exist are skipped (the review screen shows them as such).
 *
 * The caller checks ownership and runs checkDraft first.
 */

import { and, eq } from "drizzle-orm";
import { instantInTz } from "@/shared/lib/dates";
import { isPassTarget } from "@/shared/grades/scale";
import type { Db } from "@/shared/db/connection";
import {
  assignments,
  courses,
  gradeRules,
  gradeScaleEntries,
  gradingCategories,
  keyDates,
  semesters,
  syllabusDocs,
} from "@/shared/db/schema";
import { ensureSemester, semesterLabel } from "@/shared/semesters/semesters";
import type { SyllabusDraft } from "./draft";

/** Default due time when a syllabus gives only a day. */
export const DEFAULT_DUE_TIME = "23:59";
/** Weighted courses: items without stated points are scored out of 100. */
export const DEFAULT_WEIGHTED_POINTS = 100;

export const COURSE_COLORS = [
  "#a7463c",
  "#3c5aa1",
  "#b48226",
  "#00856e",
  "#7f447b",
  "#7d9849",
  "#2c7da7",
  "#b26232",
  "#68559b",
  "#bb6883",
] as const;

export function nextCourseColor(used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return COURSE_COLORS.find((c) => !taken.has(c)) ?? COURSE_COLORS[used.length % COURSE_COLORS.length];
}

export interface ApplyResult {
  courseId: string;
  created: boolean;
  counts: {
    categories: number;
    assignments: number;
    keyDates: number;
    rules: number;
  };
}

export function applySyllabusDraft(
  db: Db,
  input: {
    studentId: string;
    docId: string;
    draft: SyllabusDraft;
    timezone: string;
    /** The semester a new course goes under; without one it's filed by its term. */
    semesterId?: string | null;
    now?: Date;
  },
): ApplyResult {
  const { studentId, docId, draft, timezone } = input;
  const now = input.now ?? new Date();
  const c = draft.course;

  return db.transaction((tx) => {
    let courseId = draft.courseId;
    const created = !courseId;

    if (courseId) {
      tx.update(courses)
        .set({
          termStartDate: c.termStartDate,
          instructor: c.instructor.trim() || null,
          gradingMode: draft.gradingMode,
          targetGrade: c.targetGrade,
          goalSetAt: new Date(),
          passingPercent: isPassTarget(c.targetGrade) ? c.passingPercent : null,
        })
        .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
        .run();
    } else {
      const used = tx.select({ color: courses.color }).from(courses).where(eq(courses.studentId, studentId)).all();
      const ownSemester = input.semesterId
        ? tx
            .select({ id: semesters.id })
            .from(semesters)
            .where(and(eq(semesters.id, input.semesterId), eq(semesters.studentId, studentId)))
            .get()?.id
        : undefined;
      courseId = tx
        .insert(courses)
        .values({
          studentId,
          semesterId: ownSemester ?? ensureSemester(tx, studentId, semesterLabel(c.term, c.termStartDate)),
          code: c.code.trim(),
          name: c.name.trim(),
          term: c.term.trim(),
          termStartDate: c.termStartDate,
          instructor: c.instructor.trim() || null,
          targetGrade: c.targetGrade,
          goalSetAt: new Date(),
          passingPercent: isPassTarget(c.targetGrade) ? c.passingPercent : null,
          gradingMode: draft.gradingMode,
          color: nextCourseColor(used.map((u) => u.color)),
        })
        .returning({ id: courses.id })
        .get().id;
    }
    const cid = courseId;

    // Categories: update matches, add the rest after the existing ones.
    const existingCats = tx
      .select({
        id: gradingCategories.id,
        position: gradingCategories.position,
      })
      .from(gradingCategories)
      .where(eq(gradingCategories.courseId, cid))
      .all();
    const ownedCatIds = new Set(existingCats.map((x) => x.id));
    let position = existingCats.reduce((m, x) => Math.max(m, x.position + 1), 0);
    const categoryIdByKey = new Map<string, string>();
    let categoryCount = 0;
    for (const cat of draft.categories) {
      if (!cat.include) continue;
      const values = {
        name: cat.name.trim(),
        weight: cat.weight ?? 0,
        dropLowest: cat.dropLowest,
      };
      if (cat.existingId && ownedCatIds.has(cat.existingId)) {
        tx.update(gradingCategories).set(values).where(eq(gradingCategories.id, cat.existingId)).run();
        categoryIdByKey.set(cat.key, cat.existingId);
      } else {
        const id = tx
          .insert(gradingCategories)
          .values({ ...values, courseId: cid, position: position++ })
          .returning({ id: gradingCategories.id })
          .get().id;
        categoryIdByKey.set(cat.key, id);
      }
      categoryCount++;
    }

    // File existing work (Canvas's, usually) into the syllabus's categories. Only the
    // category changes; scores, points and dates stay as they are.
    for (const r of draft.refile) {
      const categoryId = r.categoryKey ? categoryIdByKey.get(r.categoryKey) : undefined;
      if (!categoryId) continue;
      tx.update(assignments)
        .set({ categoryId })
        .where(and(eq(assignments.id, r.assignmentId), eq(assignments.courseId, cid)))
        .run();
    }

    // The syllabus's categories now carry the weights. A Canvas group none of them took over
    // (Canvas's "Pre-course Survey" next to the syllabus's "Admin") would count a second time,
    // so it stops carrying weight; its work was filed above.
    if (draft.gradingMode === "weighted") {
      const kept = new Set(categoryIdByKey.values());
      const groups = tx
        .select({
          id: gradingCategories.id,
          weight: gradingCategories.weight,
          canvasGroupId: gradingCategories.canvasGroupId,
        })
        .from(gradingCategories)
        .where(eq(gradingCategories.courseId, cid))
        .all();
      for (const g of groups) {
        if (g.canvasGroupId && g.weight > 0 && !kept.has(g.id))
          tx.update(gradingCategories).set({ weight: 0, dropLowest: 0 }).where(eq(gradingCategories.id, g.id)).run();
      }
    }

    if (draft.useScale && draft.gradeScale.length > 0) {
      tx.delete(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, cid)).run();
      tx.insert(gradeScaleEntries)
        .values(
          draft.gradeScale.map((s) => ({
            courseId: cid,
            letter: s.letter.trim(),
            minPercent: s.minPercent,
          })),
        )
        .run();
    }

    const newAssignments = draft.assignments
      .filter((a) => a.include && !a.existingId)
      .map((a) => ({
        courseId: cid,
        categoryId: a.categoryKey ? (categoryIdByKey.get(a.categoryKey) ?? null) : null,
        title: a.title.trim(),
        dueAt: a.due.date ? instantInTz(a.due.date, a.due.time ?? DEFAULT_DUE_TIME, timezone) : null,
        pointsPossible: a.points ?? (draft.gradingMode === "weighted" ? DEFAULT_WEIGHTED_POINTS : 0),
        isExtraCredit: a.isExtraCredit,
        status: "upcoming" as const,
        source: "syllabus" as const,
      }));
    if (newAssignments.length) tx.insert(assignments).values(newAssignments).run();

    const newKeyDates = draft.keyDates
      .filter((k) => k.include && !k.existing && k.date.date)
      .map((k) => ({
        courseId: cid,
        title: k.title.trim(),
        date: k.date.date!,
        type: k.type,
      }));
    if (newKeyDates.length) tx.insert(keyDates).values(newKeyDates).run();

    const newRules = draft.rules
      .filter((r) => r.include && !r.existing)
      .map((r) => ({
        courseId: cid,
        description: r.description.trim(),
        sourceQuote: r.quote,
        source: "syllabus" as const,
      }));
    if (newRules.length) tx.insert(gradeRules).values(newRules).run();

    tx.update(syllabusDocs)
      .set({ courseId: cid, status: "confirmed", confirmedAt: now })
      .where(and(eq(syllabusDocs.id, docId), eq(syllabusDocs.studentId, studentId)))
      .run();

    return {
      courseId: cid,
      created,
      counts: {
        categories: categoryCount,
        assignments: newAssignments.length,
        keyDates: newKeyDates.length,
        rules: newRules.length,
      },
    };
  });
}

/** Loads what the review screen needs to match a draft against an existing course. */
export function loadExistingCourse(db: Db, studentId: string, courseId: string) {
  const course = db.query.courses
    .findFirst({
      where: and(eq(courses.id, courseId), eq(courses.studentId, studentId)),
      with: {
        categories: { columns: { id: true, name: true } },
        assignments: {
          columns: {
            id: true,
            title: true,
            categoryId: true,
            pointsPossible: true,
            score: true,
            canvasAssignmentId: true,
          },
        },
        keyDates: { columns: { title: true, date: true } },
        gradeRules: { columns: { description: true } },
      },
    })
    .sync();
  if (!course) return null;
  return {
    id: course.id,
    code: course.code,
    name: course.name,
    instructor: course.instructor,
    term: course.term,
    termStartDate: course.termStartDate,
    targetGrade: course.targetGrade,
    passingPercent: course.passingPercent,
    gradingMode: course.gradingMode,
    categories: course.categories,
    assignments: course.assignments.map(({ canvasAssignmentId, ...a }) => ({
      ...a,
      fromCanvas: !!canvasAssignmentId,
    })),
    keyDates: course.keyDates,
    rules: course.gradeRules,
  };
}
