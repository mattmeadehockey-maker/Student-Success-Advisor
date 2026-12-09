/**
 * Counts, across every course with a fresh Canvas score, how many differ from Canvas's own number by more than
 * CANVAS_GAP_PTS. Counts only: no course, student or score leaves this function. A maths or syllabus-reading bug
 * would show up here before a student notices it. No Next imports, so tests run it on an in-memory database.
 */

import { isNotNull } from "drizzle-orm";
import { canvasCheck } from "@/features/courses/lib/canvas-check";
import type { Db } from "@/shared/db/connection";
import { CANVAS_AUTO_SYNC_AFTER_MS } from "@/shared/config";
import { toGradeInput, type CourseBundle } from "@/shared/db/mappers";
import { courses } from "@/shared/db/schema";
import { studentScale } from "@/shared/data/gpa-store";
import { toLetterScale } from "@/shared/gpa";
import { currentGrade } from "@/shared/grades";

export interface CanvasCompare {
  /** Courses with a Canvas score synced recently enough to compare. */
  compared: number;
  /** Of those, how many differ by more than the allowed gap. */
  differs: number;
}

export function compareWithCanvas(db: Db, now: Date = new Date()): CanvasCompare {
  const rows = db.query.courses
    .findMany({
      where: isNotNull(courses.canvasCurrentScore),
      with: { categories: true, scale: true, assignments: true },
    })
    .sync();
  const scales = new Map<string, ReturnType<typeof toLetterScale>>();
  let compared = 0;
  let differs = 0;
  for (const row of rows) {
    if (row.canvasCurrentScore === null || !row.canvasScoreSyncedAt) continue;
    if (!scales.has(row.studentId)) scales.set(row.studentId, toLetterScale(studentScale(db, row.studentId)));
    const input = toGradeInput({ ...row, gradeRules: [], defaultScale: scales.get(row.studentId) } as CourseBundle);
    const ours = currentGrade(input).percent;
    if (ours === null) continue;
    const syncedAt = row.canvasScoreSyncedAt.getTime();
    // Only a fresh Canvas score counts; an old one that differs is just out of date. The gap is the course page's own.
    if (now.getTime() - syncedAt > CANVAS_AUTO_SYNC_AFTER_MS) continue;
    const check = canvasCheck({ ours, canvas: row.canvasCurrentScore, syncedAt, now: now.getTime() });
    compared += 1;
    if (check?.kind === "differs") differs += 1;
  }
  return { compared, differs };
}
