/**
 * Performs a suggested action the student tapped (see `suggest.ts`): re-checks everything against the student's own
 * data and writes. No Next imports, so tests run it on an in-memory database.
 */

import { and, eq } from "drizzle-orm";
import { addJournalEntry, checkJournalInput } from "@/features/journal/lib/journal";
import { isValidTarget } from "@/shared/grades";
import { studentScale } from "@/shared/data/gpa-store";
import type { Db } from "@/shared/db/connection";
import { scaleFor } from "@/shared/db/mappers";
import { parseAction } from "./suggest";
import { courses, gradeScaleEntries, keyDates, personalEvents, tasks } from "@/shared/db/schema";
import { toLetterScale } from "@/shared/gpa";
import { courseLabel } from "@/shared/lib/course-name";

const norm = (s: string) => s.replace(/[\s-]+/g, "").toLowerCase();

/** The student's course whose code (or the name they gave it) matches; newest first when a code repeats. */
function findCourse(db: Db, studentId: string, wanted: string) {
  const want = norm(wanted);
  if (!want) return null;
  const rows = db.select().from(courses).where(eq(courses.studentId, studentId)).all();
  return (
    rows
      .filter((c) => norm(c.code) === want || norm(courseLabel(c)) === want)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
  );
}

export type RunResult = { ok: boolean; message: string };

/** Performs one confirmed action for one student. Everything is re-checked here; nothing is trusted from the page. */
export function runAction(db: Db, studentId: string, raw: unknown, now: Date = new Date()): RunResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  const act = parseAction(
    String(r.type ?? ""),
    r.type === "journal"
      ? String(r.note ?? "")
      : [r.course, r.title ?? r.letter, r.date, r.minutes].map((v) => String(v ?? "")).join("|"),
  );
  if (!act) return { ok: false, message: "That suggestion can't be used." };

  if (act.type === "task") {
    const course = findCourse(db, studentId, act.course);
    if (!course) return { ok: false, message: `You don't have a course called ${act.course}.` };
    db.insert(tasks)
      .values({ courseId: course.id, title: act.title, scheduledFor: act.date, estimatedMinutes: act.minutes })
      .run();
    return { ok: true, message: `Added to your to-dos for ${act.date}.` };
  }
  if (act.type === "event") {
    const type = /exam|midterm|final|quiz/i.test(act.title) ? "exam" : "other";
    if (!act.course || /^(none|personal)$/i.test(act.course)) {
      db.insert(personalEvents).values({ studentId, title: act.title, date: act.date, type }).run();
      return { ok: true, message: "Added to your calendar." };
    }
    const course = findCourse(db, studentId, act.course);
    if (!course) return { ok: false, message: `You don't have a course called ${act.course}.` };
    db.insert(keyDates).values({ courseId: course.id, title: act.title, date: act.date, type }).run();
    return { ok: true, message: "Added to your calendar." };
  }
  if (act.type === "goal") {
    const course = findCourse(db, studentId, act.course);
    if (!course) return { ok: false, message: `You don't have a course called ${act.course}.` };
    const stored = db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, course.id)).all();
    const scale = scaleFor(stored, toLetterScale(studentScale(db, studentId)));
    if (!isValidTarget(act.letter, scale))
      return { ok: false, message: `${act.letter} isn't on ${act.course}'s grade scale.` };
    db.update(courses)
      .set({ targetGrade: act.letter, goalSetAt: new Date(), passingPercent: null })
      .where(and(eq(courses.id, course.id), eq(courses.studentId, studentId)))
      .run();
    return { ok: true, message: `Your ${act.course} goal is now ${act.letter}.` };
  }
  if (act.type === "advisor") return { ok: false, message: "That opens the advisor card; nothing to save." };
  const check = checkJournalInput({ note: act.note, tag: "Advisor", courseIds: [] });
  if (!check.ok) return { ok: false, message: check.message };
  const saved = addJournalEntry(db, studentId, check.value, now);
  return saved.ok ? { ok: true, message: "Saved to your journal." } : { ok: false, message: saved.message };
}
