/**
 * Seeds the demo student.
 *   npm run db:seed    — seeds an empty database
 *   npm run db:reset   — deletes all students (and everything under them), then seeds
 */

import { openDb, type Db } from "./connection";
import * as s from "./schema";
import { buildSeedData, type SeedData } from "./seed-data";

export function writeSeed(db: Db, data: SeedData): string {
  return db.transaction((tx) => {
    const [student] = tx
      .insert(s.students)
      .values({ name: data.student.name, timezone: data.student.timezone })
      .returning()
      .all();

    for (const c of data.courses) {
      const [course] = tx
        .insert(s.courses)
        .values({
          studentId: student.id,
          code: c.code,
          name: c.name,
          instructor: c.instructor,
          term: data.term,
          termStartDate: data.termStartDate,
          gradingMode: c.gradingMode,
          targetGrade: c.targetGrade,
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

      for (const k of c.keyDates) tx.insert(s.keyDates).values({ courseId: course.id, ...k }).run();
      for (const r of c.rules) {
        tx.insert(s.gradeRules).values({ courseId: course.id, ...r, source: "syllabus" }).run();
      }
      for (const t of c.tasks) {
        tx.insert(s.tasks)
          .values({
            courseId: course.id,
            assignmentId: t.assignment ? (assignmentIds.get(t.assignment) ?? null) : null,
            title: t.title,
            scheduledFor: t.scheduledFor,
            estimatedMinutes: t.estimatedMinutes,
            done: t.done,
          })
          .run();
      }
    }
    return student.id;
  });
}

function main() {
  const reset = process.argv.includes("--reset");
  const db = openDb();
  const existing = db.select({ id: s.students.id }).from(s.students).all();

  if (existing.length > 0 && !reset) {
    console.log("Database already has data. Run `npm run db:reset` to wipe it and reseed.");
    return;
  }
  if (reset) db.delete(s.students).run();

  const data = buildSeedData();
  writeSeed(db, data);
  const count = data.courses.reduce((n, c) => n + c.assignments.length, 0);
  console.log(
    `Seeded ${data.courses.length} courses, ${count} assignments (${data.term}, term start ${data.termStartDate}, tz ${data.student.timezone}).`,
  );
}

// Only run when executed directly (tsx src/lib/db/seed.ts), not when imported by tests.
if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/lib/db/seed.ts")) main();
