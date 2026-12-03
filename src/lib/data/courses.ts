/**
 * Server-side data access for pages.
 *
 * better-sqlite3 is synchronous, so with Cache Components every read calls
 * `await connection()` first; otherwise the query would run once at build time
 * and its result would be baked into static HTML. Callers render these inside
 * <Suspense>.
 */

import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { summarizeCourse, toGradeInput, type CourseBundle, type CourseSummary } from "@/lib/db/mappers";
import { courses, students, type Assignment, type Student } from "@/lib/db/schema";
import { currentGrade, gradeHistory, type CourseGradeInput, type GradeEvent, type GradeResult } from "@/lib/grades";

/**
 * The signed-in student. Every page, action and route reads data through this, so it is the one place
 * that decides whose data is shown: no valid session cookie sends the browser to the sign-in page.
 * Reads cookies, so callers render inside <Suspense>.
 */
export async function getCurrentStudent(): Promise<Student> {
  const session = await currentSession();
  const student = session ? db.select().from(students).where(eq(students.id, session.studentId)).get() : undefined;
  if (!student) redirect("/login");
  return student;
}

const bundleWith = {
  categories: true,
  scale: true,
  assignments: true,
  gradeRules: true,
} as const;

export async function getCourseBundles(studentId: string): Promise<CourseBundle[]> {
  await connection();
  return db.query.courses.findMany({
    where: eq(courses.studentId, studentId),
    orderBy: asc(courses.code),
    with: bundleWith,
  });
}

export async function getCourseSummaries(): Promise<{
  student: Student | null;
  summaries: CourseSummary[];
}> {
  const student = await getCurrentStudent();
  if (!student) return { student: null, summaries: [] };
  const bundles = await getCourseBundles(student.id);
  const now = new Date();
  return { student, summaries: bundles.map((b) => summarizeCourse(b, now)) };
}

// ---------------------------------------------------------------------------
// Grade-over-time
// ---------------------------------------------------------------------------

export interface ChartPoint {
  /** ms since epoch (serializable for client charts). */
  t: number;
  percent: number;
}

function gradeEvents(assignments: Assignment[], now: Date): GradeEvent[] {
  const events: GradeEvent[] = [];
  for (const a of assignments) {
    if (a.status === "excused") continue;
    const known = a.score !== null || a.status === "missing";
    if (!known) continue;
    const at = a.gradedAt ?? a.dueAt ?? now;
    events.push({ itemId: a.id, at: at.getTime() > now.getTime() ? now : at });
  }
  return events;
}

export function courseHistory(bundle: CourseBundle, now: Date = new Date()): ChartPoint[] {
  return gradeHistory(toGradeInput(bundle), gradeEvents(bundle.assignments, now)).map((p) => ({
    t: p.at.getTime(),
    percent: p.percent,
  }));
}

export interface CourseCard extends CourseSummary {
  history: ChartPoint[];
}

export async function getCourseCards(): Promise<{
  student: Student | null;
  cards: CourseCard[];
}> {
  const student = await getCurrentStudent();
  if (!student) return { student: null, cards: [] };
  const now = new Date();
  const bundles = await getCourseBundles(student.id);
  return {
    student,
    cards: bundles.map((b) => ({
      ...summarizeCourse(b, now),
      history: courseHistory(b, now),
    })),
  };
}

// ---------------------------------------------------------------------------
// Course detail
// ---------------------------------------------------------------------------

export interface AssignmentRow {
  id: string;
  title: string;
  categoryId: string | null;
  categoryName: string;
  dueAt: Date | null;
  pointsPossible: number;
  score: number | null;
  status: Assignment["status"];
  isExtraCredit: boolean;
  source: Assignment["source"];
}

export interface CourseDetail {
  student: Student;
  summary: CourseSummary;
  instructor: string | null;
  term: string;
  /** The student's own passing line for a Pass / Fail target; null = the scale's lowest passing letter. */
  passingPercent: number | null;
  canvasCurrentScore: number | null;
  input: CourseGradeInput;
  current: GradeResult;
  categories: {
    id: string;
    name: string;
    weight: number;
    dropLowest: number;
    notes: string | null;
  }[];
  assignments: AssignmentRow[];
  rules: { id: string; description: string; sourceQuote: string | null }[];
  history: ChartPoint[];
}

export async function getCourseDetail(courseId: string): Promise<CourseDetail | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const bundle = await db.query.courses.findFirst({
    where: and(eq(courses.id, courseId), eq(courses.studentId, student.id)),
    with: bundleWith,
  });
  if (!bundle) return null;

  const now = new Date();
  const input = toGradeInput(bundle);
  const categories = [...bundle.categories].sort((a, b) => a.position - b.position);
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  return {
    student,
    summary: summarizeCourse(bundle, now),
    instructor: bundle.instructor,
    term: bundle.term,
    passingPercent: bundle.passingPercent,
    canvasCurrentScore: bundle.canvasCurrentScore,
    input,
    current: currentGrade(input),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      weight: c.weight,
      dropLowest: c.dropLowest,
      notes: c.notes,
    })),
    assignments: [...bundle.assignments]
      .sort((a, b) => (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity))
      .map((a) => ({
        id: a.id,
        title: a.title,
        categoryId: a.categoryId,
        categoryName: (a.categoryId && categoryName.get(a.categoryId)) || "Uncategorized",
        dueAt: a.dueAt,
        pointsPossible: a.pointsPossible,
        score: a.score,
        status: a.status,
        isExtraCredit: a.isExtraCredit,
        source: a.source,
      })),
    rules: bundle.gradeRules.map((r) => ({
      id: r.id,
      description: r.description,
      sourceQuote: r.sourceQuote,
    })),
    history: courseHistory(bundle, now),
  };
}
