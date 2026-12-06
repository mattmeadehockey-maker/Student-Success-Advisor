/**
 * Seeds the demo student, or starts an empty dashboard.
 *   npm run db:seed    — seeds an empty database
 *   npm run db:reset   — deletes all students (and everything under them), then seeds
 *   npm run db:fresh   — deletes the demo data and creates an empty student for real
 *                        classes; refuses to delete classes you added unless given --yes
 */

import fs from "node:fs";
import path from "node:path";
import { count, eq, ne } from "drizzle-orm";
import { openDb, type Db } from "./connection";
import * as s from "./schema";
import { replan } from "@/features/planner/plan/replan";
import { ensureSemester, semesterLabel } from "@/shared/semesters/semesters";
import { UPLOAD_DIR } from "@/features/courses/syllabus/uploads";
import { buildSeedData, DEMO_STUDENT_NAME, type SeedData } from "./seed-data";

/** Uploaded syllabus PDFs live on disk, outside the cascade. */
const clearUploads = () => fs.rmSync(path.resolve(UPLOAD_DIR), { recursive: true, force: true });

/**
 * Courses that don't belong to the demo student: the student's own classes.
 */
export function ownCourseCount(db: Db): number {
  return db
    .select({ n: count() })
    .from(s.courses)
    .innerJoin(s.students, eq(s.students.id, s.courses.studentId))
    .where(ne(s.students.name, DEMO_STUDENT_NAME))
    .get()!.n;
}

/** Replaces everything with one student and no courses, keeping the daily cap if one was set. */
export function writeFresh(db: Db, timezone: string): { studentId: string; dailyHoursCap: number } {
  const previousCap = db.select({ cap: s.students.dailyHoursCap }).from(s.students).limit(1).get()?.cap;
  return db.transaction((tx) => {
    tx.delete(s.students).run();
    const student = tx
      .insert(s.students)
      .values({ name: "Student", timezone, ...(previousCap != null && { dailyHoursCap: previousCap }) })
      .returning()
      .get();
    return { studentId: student.id, dailyHoursCap: student.dailyHoursCap };
  });
}

function fresh(db: Db) {
  const own = ownCourseCount(db);
  if (own > 0 && !process.argv.includes("--yes")) {
    console.log(
      `Your database has ${own} course${own === 1 ? "" : "s"} you added. Nothing was deleted.
` + "To delete everything and start over, run: npm run db:fresh -- --yes",
    );
    process.exitCode = 1;
    return;
  }
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
  const { dailyHoursCap } = writeFresh(db, timezone);
  clearUploads();
  console.log(
    `Started fresh: no courses, time zone ${timezone}, daily cap ${dailyHoursCap}h. ` +
      "Add classes by uploading a syllabus or linking Canvas courses in Settings.",
  );
}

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
          semesterId: ensureSemester(tx, student.id, semesterLabel(data.term, data.termStartDate)),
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

function main() {
  const db = openDb();
  if (process.argv.includes("--fresh")) return fresh(db);

  const reset = process.argv.includes("--reset");
  const existing = db.select({ id: s.students.id }).from(s.students).all();

  if (existing.length > 0 && !reset) {
    console.log("Database already has data. Run `npm run db:reset` to wipe it and reseed.");
    return;
  }
  if (reset) {
    db.delete(s.students).run(); // everything else cascades
    clearUploads();
  }

  const data = buildSeedData();
  const studentId = writeSeed(db, data);
  // Build the daily plan (template steps; Claude refines them in the app when a key is set).
  const plan = replan(db, studentId);
  const count = data.courses.reduce((n, c) => n + c.assignments.length, 0);
  console.log(
    `Seeded ${data.courses.length} courses, ${count} assignments, ${plan.inserted} planned tasks (${data.term}, term start ${data.termStartDate}, tz ${data.student.timezone}).`,
  );
}

// Only run when executed directly (tsx src/shared/db/seed.ts), not when imported by tests.
if (process.argv[1]?.replace(/\\/g, "/").endsWith("src/shared/db/seed.ts")) main();
