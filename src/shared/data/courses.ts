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
import { cookies, headers } from "next/headers";
import { DEMO_EDITED_COOKIE } from "@/shared/auth/constants";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { withCourseLabel } from "@/shared/lib/course-name";
import { currentSession } from "@/shared/auth/session";
import { activeDemoStudent, peekDemoStudent, visitorDemoStudent } from "@/shared/data/demo";
import { db } from "@/shared/db/client";
import { summarizeCourse, toGradeInput, type CourseBundle, type CourseSummary } from "@/shared/db/mappers";
import { courses, students, type Assignment, type Semester, type Student } from "@/shared/db/schema";
import { computeGpa, gpaSummary, withFinalGrade, type FinalGrade, type GpaCourse, type GpaResult } from "@/shared/gpa";
import { studentScale, withDefaultScale } from "@/shared/data/gpa-store";
import { provisionalCourseIds } from "@/shared/data/provisional";
import { listSemesters } from "@/shared/semesters/semesters";
import { canvasCheck, type CanvasCheck } from "@/features/courses/lib/canvas-check";
import { loadFinalGrades, loadHistory } from "@/features/data/transcript/history";
import { currentGrade, gradeHistory, type CourseGradeInput, type GradeEvent, type GradeResult } from "@/shared/grades";

/**
 * The signed-in student. Every page, action and route reads data through this, so it is the one place
 * that decides whose data is shown: no valid session cookie sends the browser to the sign-in page, and an
 * unconfirmed email to /verify-email.
 * Reads cookies, so callers render inside <Suspense>.
 */
export async function getCurrentStudent(opts: { sandbox?: boolean | "quiet" } = {}): Promise<Student> {
  const session = await currentSession();
  // A visitor in the public demo (opened from /demo, no account) sees a seeded demo student, read-only.
  if (!session) {
    const visitor = await visitorDemoStudent();
    if (visitor) {
      await demoRequestGate(opts.sandbox);
      return visitor;
    }
  }
  // An account whose email isn't confirmed yet sees only the "check your inbox" page.
  if (session && !session.emailVerified) redirect("/verify-email");
  // Staff (advisors and administrators) have no student record and never reach a student page: they go to their own home.
  if (session && session.role === "staff") redirect("/staff");
  // A student who chose to look around the demo sees the demo student, read-only, until they leave it.
  if (session) {
    const peek = await peekDemoStudent();
    if (peek) {
      await demoRequestGate(opts.sandbox === true);
      return peek;
    }
  }
  // An admin in demo mode sees the seeded demo student instead of their own data.
  const demo = session ? await activeDemoStudent(session.isOwner) : undefined;
  if (demo) return demo;
  const student = session?.studentId
    ? db.select().from(students).where(eq(students.id, session.studentId)).get()
    : undefined;
  if (!student) redirect("/login");
  return student;
}

/**
 * The demo is read-only. Every change a student can make is a server action, and every action reads the student
 * through getCurrentStudent, so this one check covers them all: a server action's request carries a Next-Action
 * header, and a demo visitor making one is sent to a page that says this is the demo.
 *
 * Two kinds of request are let through. The page runs a few actions by itself in the background (the Canvas sync, the
 * journal takeaway) that change nothing for a demo visitor: they mark their request with withDemoReadsAllowed, because
 * the page is re-rendered inside that same request. And a request already refused once is not refused again, because
 * the notice page is rendered inside it too, and its menu reads the student as well (without this it would redirect
 * forever). Requests are told apart by their headers object, which Next keeps for the whole request.
 */
/**
 * A sandbox action (one a demo viewer may run, because it only changes their own demo) is let through, and so is the
 * rest of its request: after it runs, Next re-renders the page inside the same request, and that render reads the student
 * through here too. Anything else is refused.
 */
async function demoRequestGate(sandbox: boolean | "quiet" | undefined): Promise<void> {
  if (!sandbox) return refuseDemoWrites();
  readOnlyRequests.add(await headers());
  // A real change (not the setup wizard's answers) is remembered in a cookie, so the demo can offer a sign-up.
  if (sandbox === true)
    try {
      (await cookies()).set(DEMO_EDITED_COOKIE, "1", { path: "/", maxAge: 24 * 60 * 60, sameSite: "lax" });
    } catch {
      // Not in a place that can set cookies: the offer simply doesn't appear.
    }
}

async function refuseDemoWrites(): Promise<void> {
  const h = await headers();
  if (!h.get("next-action") || readOnlyRequests.has(h) || refusedRequests.has(h)) return;
  refusedRequests.add(h);
  redirect("/demo/read-only");
}

const readOnlyRequests = new WeakSet<object>();
const refusedRequests = new WeakSet<object>();

/**
 * Wrap the body of a server action that the page runs by itself in the background and that changes nothing for a demo
 * visitor, so the visitor isn't sent to the "this is the demo" page.
 */
export async function withDemoReadsAllowed<T>(run: () => Promise<T>): Promise<T> {
  readOnlyRequests.add(await headers());
  return run();
}

const bundleWith = {
  categories: true,
  scale: true,
  assignments: true,
  gradeRules: true,
} as const;

export async function getCourseBundles(studentId: string): Promise<CourseBundle[]> {
  await connection();
  const rows = db.query.courses.findMany({
    where: eq(courses.studentId, studentId),
    orderBy: asc(courses.code),
    with: bundleWith,
  });
  return withDefaultScale(db, studentId, (await rows).map(withCourseLabel));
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

export interface SemesterGroup {
  semester: Semester;
  cards: CourseCard[];
}

/** A course card on the Gradebook's Courses tab, with the final grade from the transcript once the course is finished. */
export interface SemesterCourseCard extends CourseCard {
  final: FinalGrade | null;
  /** The grade comes only from Canvas's own groups: there is no confirmed syllabus yet. */
  provisional: boolean;
}

/** The Gradebook's Courses tab: every semester in the student's order, each with its course cards. */
export async function getSemesterGroups() {
  return loadSemesterGroups(await getCurrentStudent());
}

/** The same for a given student (the signed-in one, or the one a share link shows). */
export async function loadSemesterGroups(student: Student): Promise<{
  student: Student;
  groups: (SemesterGroup & { cards: SemesterCourseCard[]; gpa: GpaResult })[];
  /** Courses with no semester (should not happen; shown rather than lost). */
  unsorted: SemesterCourseCard[];
  /** GPA as of today: the newest semester, the cumulative before it, and the cumulative with it. */
  gpa: ReturnType<typeof gpaSummary>;
}> {
  const now = new Date();
  const bundles = await getCourseBundles(student.id);
  const finals = loadFinalGrades(db, student.id);
  const provisional = provisionalCourseIds(db, student.id);
  const cardOf = new Map(
    bundles.map((b): [string, SemesterCourseCard] => [
      b.id,
      {
        ...summarizeCourse(b, now),
        history: courseHistory(b, now),
        final: finals.get(b.id) ?? null,
        provisional: provisional.has(b.id) && !finals.has(b.id),
      },
    ]),
  );
  const semesterGroups = listSemesters(db, student.id).map((semester) => ({
    semester,
    cards: bundles.filter((b) => b.semesterId === semester.id).map((b) => cardOf.get(b.id)!),
  }));
  const known = new Set(semesterGroups.map((g) => g.semester.id));
  const unsorted = bundles.filter((b) => !b.semesterId || !known.has(b.semesterId)).map((b) => cardOf.get(b.id)!);
  // A finished course counts with its final grade from the transcript; any other with its letter today.
  const forGpa = (c: SemesterCourseCard): GpaCourse =>
    withFinalGrade(
      {
        id: c.id,
        code: c.code,
        targetGrade: c.targetGrade,
        gradedCredits: c.gradedCredits,
        letter: c.current.letter,
        bestLetter: c.bestLetter,
      },
      c.final,
    );
  const scaleRows = studentScale(db, student.id);
  const gpa = gpaSummary(
    semesterGroups.map((g) => ({ id: g.semester.id, name: g.semester.name, courses: g.cards.map(forGpa) })),
    unsorted.map(forGpa),
    scaleRows,
    student.priorGpa !== null && student.priorCredits !== null
      ? { gpa: student.priorGpa, credits: student.priorCredits }
      : null,
    loadHistory(db, student.id, scaleRows),
  );
  return {
    student,
    groups: semesterGroups.map((g) => ({ ...g, gpa: computeGpa(g.cards.map(forGpa), scaleRows) })),
    unsorted,
    gpa,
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
  /** When Canvas's score was stored (ms since epoch), or null when it never was. */
  canvasScoreSyncedAt: number | null;
  /** How Canvas's reported grade compares with ours; null when there is nothing to say. */
  canvasCheck: CanvasCheck | null;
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
  /** The final mark the student reported (course marked completed and graded), or null. */
  reported: { grade: string; percent: number | null } | null;
  /** The final grade on an imported transcript, which wins over a reported one; null when none. */
  transcriptGrade: string | null;
}

export async function getCourseDetail(courseId: string): Promise<CourseDetail | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const found = await db.query.courses.findFirst({
    where: and(eq(courses.id, courseId), eq(courses.studentId, student.id)),
    with: bundleWith,
  });
  if (!found) return null;
  const [bundle] = withDefaultScale(db, student.id, [withCourseLabel(found)]);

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
    canvasScoreSyncedAt: bundle.canvasScoreSyncedAt?.getTime() ?? null,
    canvasCheck: canvasCheck({
      ours: currentGrade(input).percent,
      canvas: bundle.canvasCurrentScore,
      syncedAt: bundle.canvasScoreSyncedAt?.getTime() ?? null,
      now: now.getTime(),
    }),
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
    reported: found.completedAt && found.finalGrade ? { grade: found.finalGrade, percent: found.finalPercent } : null,
    transcriptGrade: (() => {
      const f = loadFinalGrades(db, student.id).get(found.id);
      return f?.source === "transcript" ? f.grade : null;
    })(),
  };
}
