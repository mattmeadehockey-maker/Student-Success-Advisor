/**
 * What the email detectors read about one student, worked out once per tick: courses and their standing, deadlines
 * (with what an exam needs), the Canvas connection, syllabi waiting for review and the semesters. Database only (no
 * Next imports), built from the same pieces as the in-app notifications so the two never disagree.
 */

import { eq } from "drizzle-orm";
import type { Db } from "@/shared/db/connection";
import { courses, students, syllabusDocs, syncState } from "@/shared/db/schema";
import { summarizeCourse, toGradeInput, type CourseBundle } from "@/shared/db/mappers";
import { withDefaultScale } from "@/shared/data/gpa-store";
import { withCourseLabel } from "@/shared/lib/course-name";
import { isPassTarget, itemShareOfFinal } from "@/shared/grades";
import { listSemesters } from "@/shared/semesters/semesters";
import { kindOfWork } from "@/shared/stats/kind-of-work";
import { loadFinalGrades } from "@/features/data/transcript/history";
import type { DigestCourse } from "@/shared/digest/digest";
import type { DueInput } from "@/features/notifications/due";
import { examNeed } from "@/features/notifications/exam-need";

export interface EmailCourse {
  id: string;
  code: string;
  name: string;
  semesterId: string | null;
  termStartDate: string;
  gradedCredits: number | null;
  targetGrade: string | null;
  letter: string | null;
  percent: number | null;
  targetPercent: number;
  goalChosen: boolean;
}

export interface StudentData {
  digestCourses: DigestCourse[];
  courses: EmailCourse[];
  deadlines: DueInput["deadlines"];
  /** Semesters with their start and last due date (for "has it ended?"). */
  semesters: DueInput["semesters"];
  canvas: { lastSyncedAt: Date | null; lastError: string | null } | null;
  /** Syllabi that were read and are waiting for the student to confirm them. */
  syllabiToReview: { id: string; name: string; readyAt: Date }[];
  setup: { doneAt: Date | null; step: number; hidden: boolean };
}

const ymd = (s: string) => new Date(`${s}T12:00:00Z`);

export function loadStudentData(db: Db, studentId: string, now: Date): StudentData {
  const rows = db.query.courses
    .findMany({
      where: eq(courses.studentId, studentId),
      with: { categories: true, scale: true, assignments: true, gradeRules: true },
    })
    .sync();
  const bundles = withDefaultScale(db, studentId, rows.map(withCourseLabel)) as CourseBundle[];
  const finals = loadFinalGrades(db, studentId);

  const out: StudentData = {
    digestCourses: [],
    courses: [],
    deadlines: [],
    semesters: [],
    canvas: null,
    syllabiToReview: [],
    setup: { doneAt: null, step: 0, hidden: false },
  };

  for (const b of bundles) {
    const s = summarizeCourse(b, now);
    out.digestCourses.push({
      id: b.id,
      code: s.code,
      percent: s.current.percent,
      letter: s.current.letter,
      assignments: b.assignments,
    });
    out.courses.push({
      id: b.id,
      code: s.code,
      name: b.name,
      semesterId: b.semesterId,
      termStartDate: b.termStartDate,
      gradedCredits: b.gradedCredits,
      targetGrade: b.targetGrade,
      letter: s.current.letter,
      percent: s.current.percent,
      targetPercent: s.targetPercent,
      goalChosen: !!b.targetGrade && !isPassTarget(b.targetGrade) && s.goalState === "chosen",
    });
    if (finals.get(b.id)) continue;
    const input = toGradeInput(b);
    const kindOfCategory = new Map(b.categories.map((c) => [c.id, kindOfWork(c.name)]));
    for (const a of b.assignments) {
      if (!a.dueAt || (a.status !== "upcoming" && a.status !== "missing") || a.isExtraCredit) continue;
      const exam = kindOfCategory.get(a.categoryId ?? "") === "exam" || kindOfWork(a.title) === "exam";
      out.deadlines.push({
        id: a.id,
        courseId: b.id,
        course: b.displayName?.trim() || b.code,
        title: a.title,
        dueAt: a.dueAt,
        exam,
        share: itemShareOfFinal(input, a.id),
        needed: exam ? examNeed(b, input, a.id) : null,
      });
    }
  }

  out.semesters = listSemesters(db, studentId).map((s) => {
    const mine = bundles.filter((b) => b.semesterId === s.id);
    const starts = mine.map((b) => ymd(b.termStartDate).getTime());
    const dues = mine.flatMap((b) => b.assignments.map((a) => a.dueAt?.getTime() ?? null)).filter((t) => t !== null);
    return {
      id: s.id,
      name: s.name,
      start: starts.length ? new Date(Math.min(...starts)) : null,
      lastDue: dues.length ? new Date(Math.max(...dues)) : null,
    };
  });

  const canvas = db
    .select()
    .from(syncState)
    .where(eq(syncState.studentId, studentId))
    .all()
    .find((r) => r.source === "canvas");
  if (canvas) out.canvas = { lastSyncedAt: canvas.lastSyncedAt, lastError: canvas.lastError };

  out.syllabiToReview = db
    .select({
      id: syllabusDocs.id,
      name: syllabusDocs.originalName,
      readyAt: syllabusDocs.uploadedAt,
      status: syllabusDocs.status,
    })
    .from(syllabusDocs)
    .where(eq(syllabusDocs.studentId, studentId))
    .all()
    .filter((d) => d.status === "ready")
    .map((d) => ({ id: d.id, name: d.name, readyAt: d.readyAt }));

  const st = db
    .select({ doneAt: students.onboardingDoneAt, step: students.onboardingStep, hidden: students.setupHidden })
    .from(students)
    .where(eq(students.id, studentId))
    .get();
  if (st) out.setup = st;
  return out;
}
