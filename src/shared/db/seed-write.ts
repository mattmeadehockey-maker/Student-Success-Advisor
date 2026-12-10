/** Writes a seeded student and their courses. Non-destructive; shared by the seed script and demo mode. */

import type { Db } from "./connection";
import * as s from "./schema";
import { ensureSemester, semesterLabel } from "@/shared/semesters/semesters";
import type { SeedData } from "./seed-data";

export function writeSeed(db: Db, data: SeedData): string {
  return db.transaction((tx) => {
    const [student] = tx
      .insert(s.students)
      // A seeded student is not a new account: no setup wizard.
      .values({ name: data.student.name, timezone: data.student.timezone, onboardingDoneAt: new Date() })
      .returning()
      .all();

    for (const c of data.courses) {
      const [course] = tx
        .insert(s.courses)
        .values({
          studentId: student.id,
          semesterId: ensureSemester(tx, student.id, semesterLabel(data.term, data.termStartDate)),
          code: c.code,
          name: c.name,
          instructor: c.instructor,
          term: data.term,
          termStartDate: data.termStartDate,
          gradingMode: c.gradingMode,
          targetGrade: c.targetGrade,
          gradedCredits: c.credits,
          goalSetAt: new Date(),
          color: c.color,
        })
        .returning()
        .all();

      const categoryIds = new Map<string, string>();
      c.categories.forEach((cat, position) => {
        const [row] = tx
          .insert(s.gradingCategories)
          .values({ courseId: course.id, ...cat, position })
          .returning()
          .all();
        categoryIds.set(cat.name, row.id);
      });

      const assignmentIds = new Map<string, string>();
      for (const a of c.assignments) {
        const [row] = tx
          .insert(s.assignments)
          .values({
            courseId: course.id,
            categoryId: categoryIds.get(a.category) ?? null,
            title: a.title,
            dueAt: a.dueAt,
            pointsPossible: a.pointsPossible,
            score: a.score,
            status: a.status,
            isExtraCredit: a.isExtraCredit,
            source: "manual",
            estimatedHours: a.estimatedHours,
            gradedAt: a.gradedAt,
          })
          .returning()
          .all();
        assignmentIds.set(a.title, row.id);
      }

      for (const k of c.keyDates)
        tx.insert(s.keyDates)
          .values({ courseId: course.id, ...k })
          .run();
      for (const r of c.rules) {
        tx.insert(s.gradeRules)
          .values({ courseId: course.id, ...r, source: "syllabus" })
          .run();
      }
    }
    return student.id;
  });
}
