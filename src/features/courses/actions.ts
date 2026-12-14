"use server";

/**
 * Server actions. Each one checks that the record belongs to the current
 * student (single user today, but the check is where auth plugs in), validates
 * input with zod, writes, then refreshes the current route.
 */

import { and, eq } from "drizzle-orm";
import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { checkDisplayName } from "@/shared/lib/course-name";
import { getCurrentStudent } from "@/shared/data/courses";
import {
  checkGradeScale,
  DEFAULT_SCALE_ROWS,
  parseCredits,
  checkHonors,
  parsePriorGpa,
  toLetterScale,
} from "@/shared/gpa";
import { saveStudentScale, studentScale } from "@/shared/data/gpa-store";
import { canonicalTimeZone } from "@/shared/lib/timezone";
import { instantInTz, isValidYmd } from "@/shared/lib/dates";
import { db } from "@/shared/db/client";
import { scaleFor } from "@/shared/db/mappers";
import { isPassTarget, isValidTarget, type GradeScaleEntry } from "@/shared/grades";
import {
  ASSIGNMENT_STATUSES,
  assignments,
  courses,
  gradeScaleEntries,
  gradingCategories,
  students,
} from "@/shared/db/schema";

export interface ActionResult {
  ok: boolean;
  message: string;
}

/**
 * Refresh the page being viewed and drop every page the client kept (the course page you opened
 * before changing a target, the Advisor, the course list), so no screen keeps showing the old value.
 */
function refreshEverywhere() {
  revalidatePath("/", "layout");
  refresh();
}

async function requireStudent() {
  // Everything here only edits the student's own grades and settings, so a demo student may do it too.
  const student = await getCurrentStudent({ sandbox: true });
  if (!student) throw new Error("You're not signed in.");
  return student;
}

function ownsCourse(studentId: string, courseId: string): boolean {
  return !!db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.studentId, studentId)))
    .get();
}

// ---------------------------------------------------------------------------

const gradeSchema = z.object({
  assignmentId: z.string().min(1),
  score: z.number().finite().min(0).max(10_000).nullable(),
  status: z.enum(ASSIGNMENT_STATUSES),
});

export async function updateAssignmentGrade(input: z.input<typeof gradeSchema>): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = gradeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Invalid score." };
  const { assignmentId, score } = parsed.data;
  let { status } = parsed.data;

  const row = db.select().from(assignments).where(eq(assignments.id, assignmentId)).get();
  if (!row || !ownsCourse(student.id, row.courseId)) return { ok: false, message: "Assignment not found." };

  // A recorded score means it's graded, unless it's explicitly missing/excused.
  if (score !== null && (status === "upcoming" || status === "submitted")) status = "graded";
  if (score === null && status === "graded") status = row.dueAt && row.dueAt < new Date() ? "submitted" : "upcoming";

  const gradedAt = score === null ? null : row.score === score && row.gradedAt ? row.gradedAt : new Date();
  db.update(assignments).set({ score, status, gradedAt }).where(eq(assignments.id, assignmentId)).run();
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/**
 * Adds one assignment by hand: a title, its points, which category it counts in, and optionally the score and the
 * date. For a past course whose work isn't in Canvas or a syllabus, or any course with something missing.
 * A score makes it graded; the date is the due date and, with a score, when it was graded.
 */
export async function addAssignment(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const title = String(formData.get("title") ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return { ok: false, message: "Give the assignment a title." };
  if (title.length > 160) return { ok: false, message: "The title is too long (160 characters at most)." };

  const number = (name: string): number | null | "invalid" => {
    const text = String(formData.get(name) ?? "").trim();
    if (!text) return null;
    const n = Number(text);
    return Number.isFinite(n) && n >= 0 && n <= 10_000 ? n : "invalid";
  };
  const points = number("points");
  if (points === "invalid" || points === null)
    return { ok: false, message: "Points must be a number from 0 to 10,000." };
  const score = number("score");
  if (score === "invalid") return { ok: false, message: "The score must be a number from 0 to 10,000." };

  const categoryRaw = String(formData.get("categoryId") ?? "");
  const category = categoryRaw
    ? db
        .select({ id: gradingCategories.id })
        .from(gradingCategories)
        .where(and(eq(gradingCategories.id, categoryRaw), eq(gradingCategories.courseId, courseId)))
        .get()
    : undefined;
  if (categoryRaw && !category) return { ok: false, message: "Pick one of this course's categories." };

  const day = String(formData.get("date") ?? "").trim();
  if (day && !isValidYmd(day)) return { ok: false, message: "Use a date like 2025-03-14." };
  const at = day ? instantInTz(day, "12:00", student.timezone) : null;

  db.insert(assignments)
    .values({
      courseId,
      categoryId: category?.id ?? null,
      title,
      pointsPossible: points,
      score,
      status: score === null ? "upcoming" : "graded",
      dueAt: at,
      gradedAt: score === null ? null : (at ?? new Date()),
      source: "manual",
    })
    .run();
  refreshEverywhere();
  return { ok: true, message: "Added " + title };
}

const courseSettingsSchema = z.object({
  courseId: z.string().min(1),
  targetGrade: z.string().min(1),
  termStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

/** A cutoff typed by hand: blank means "not set", anything else must be a percent. */
function parsePercent(raw: FormDataEntryValue | null): number | null | "invalid" {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : "invalid";
}

export async function updateCourseSettings(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = courseSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Invalid input." };
  const { courseId, targetGrade, termStartDate } = parsed.data;
  if (!ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const storedRows = db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).all();
  let scale = scaleFor(storedRows, toLetterScale(studentScale(db, student.id)));

  // Hand-entered cutoffs ("cutoff:A" = 93.5). They replace the scale only when something changed.
  const typed = [...formData.entries()].filter(([k]) => k.startsWith("cutoff:"));
  let newScale: GradeScaleEntry[] | null = null;
  if (typed.length > 0) {
    const letters = typed.map(([k]) => k.slice("cutoff:".length));
    if (letters.length !== scale.length || !scale.every((e) => letters.includes(e.letter)))
      return { ok: false, message: "The grade scale changed since this page loaded. Refresh and try again." };
    const entries: GradeScaleEntry[] = [];
    for (const [k, raw] of typed) {
      const minPercent = parsePercent(raw);
      if (minPercent === null || minPercent === "invalid")
        return { ok: false, message: `${k.slice("cutoff:".length)} needs a cutoff between 0 and 100.` };
      entries.push({ letter: k.slice("cutoff:".length), minPercent });
    }
    // Keep the course's letter order (highest first); each cutoff must sit below the one above it.
    const order = scale.map((e) => e.letter);
    entries.sort((a, b) => order.indexOf(a.letter) - order.indexOf(b.letter));
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].minPercent >= entries[i - 1].minPercent)
        return { ok: false, message: `${entries[i].letter} must be below ${entries[i - 1].letter}.` };
    }
    if (entries.some((e, i) => e.minPercent !== scale[i].minPercent)) newScale = entries;
    scale = newScale ?? scale;
  }

  if (!isValidTarget(targetGrade, scale)) return { ok: false, message: "That letter isn't on this course's scale." };

  const passingPercent = parsePercent(formData.get("passingPercent"));
  if (passingPercent === "invalid") return { ok: false, message: "Passing grade needs a percent from 0 to 100." };

  // Credits only mean something for a letter-graded course; a pass/fail course has none.
  const credits = isPassTarget(targetGrade) ? null : parseCredits(formData.get("gradedCredits"));
  if (credits === "invalid") return { ok: false, message: "Graded credits must be a whole number from 1 to 12." };

  db.transaction((tx) => {
    if (newScale) {
      tx.delete(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).run();
      tx.insert(gradeScaleEntries)
        .values(newScale.map((e) => ({ courseId, letter: e.letter, minPercent: e.minPercent })))
        .run();
    }
    tx.update(courses)
      .set({
        targetGrade,
        goalSetAt: new Date(),
        termStartDate,
        passingPercent: isPassTarget(targetGrade) ? passingPercent : null,
        gradedCredits: credits,
      })
      .where(eq(courses.id, courseId))
      .run();
  });
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/**
 * The name the student calls a course ("Security Valuation"). Empty, or the reset button, goes back to the official
 * name. Only this action writes `display_name`: Canvas sync and syllabus imports never touch it.
 */
export async function updateDisplayName(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const reset = formData.get("reset") !== null;
  const check = reset ? ({ ok: true, value: null } as const) : checkDisplayName(formData.get("displayName"));
  if (!check.ok) return { ok: false, message: check.message };

  db.update(courses)
    .set({ displayName: check.value })
    .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
    .run();
  refreshEverywhere();
  return { ok: true, message: check.value ? "Saved" : "Using the official name" };
}

/**
 * Grading breakdown typed in by hand, for a course with no syllabus (or one the syllabus didn't cover):
 * the grading mode, each category's weight and drop-lowest count, and optionally one new category.
 * Saving it makes the breakdown the student's: Canvas sync stops changing categories on this course.
 */
export async function updateGradeBreakdown(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const mode = formData.get("gradingMode");
  if (mode !== "weighted" && mode !== "points") return { ok: false, message: "Pick weighted or total points." };

  const existing = db.select().from(gradingCategories).where(eq(gradingCategories.courseId, courseId)).all();
  const edits: { id: string; weight: number; dropLowest: number }[] = [];
  for (const c of existing) {
    const weight = parsePercent(formData.get(`weight:${c.id}`));
    const drop = Number(String(formData.get(`drop:${c.id}`) ?? "0").trim() || "0");
    if (weight === "invalid") return { ok: false, message: `${c.name}: weight must be 0 to 100.` };
    if (!Number.isInteger(drop) || drop < 0 || drop > 50)
      return { ok: false, message: `${c.name}: drop-lowest must be a whole number from 0 to 50.` };
    // Weights are greyed out (and not sent) in points mode; keep what was there.
    edits.push({ id: c.id, weight: mode === "points" ? c.weight : (weight ?? 0), dropLowest: drop });
  }

  const newName = String(formData.get("newName") ?? "").trim();
  const newWeight = parsePercent(formData.get("newWeight"));
  const newDrop = Number(String(formData.get("newDrop") ?? "0").trim() || "0");
  if (newName) {
    if (newWeight === "invalid") return { ok: false, message: "New category: weight must be 0 to 100." };
    if (!Number.isInteger(newDrop) || newDrop < 0 || newDrop > 50)
      return { ok: false, message: "New category: drop-lowest must be a whole number from 0 to 50." };
    if (existing.some((c) => c.name.trim().toLowerCase() === newName.toLowerCase()))
      return { ok: false, message: `There's already a category called ${newName}.` };
  }

  db.transaction((tx) => {
    tx.update(courses).set({ gradingMode: mode }).where(eq(courses.id, courseId)).run();
    for (const e of edits)
      tx.update(gradingCategories)
        .set({ weight: e.weight, dropLowest: e.dropLowest })
        .where(and(eq(gradingCategories.id, e.id), eq(gradingCategories.courseId, courseId)))
        .run();
    if (newName)
      tx.insert(gradingCategories)
        .values({
          courseId,
          name: newName,
          weight: newWeight === "invalid" ? 0 : (newWeight ?? 0),
          dropLowest: newDrop,
          position: existing.reduce((m, c) => Math.max(m, c.position + 1), 0),
        })
        .run();
  });
  refreshEverywhere();

  const total = edits.reduce((s, e) => s + e.weight, 0) + (newName && typeof newWeight === "number" ? newWeight : 0);
  return {
    ok: true,
    message:
      mode === "weighted" && Math.abs(total - 100) > 0.05 ? `Saved. Weights total ${total}%, not 100%.` : "Saved",
  };
}

/**
 * Settings → Account: the student's time zone. It decides what "today" is and which day a due time falls on,
 * and when the calendar's days start.
 */
export async function updateTimeZone(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const zone = canonicalTimeZone(formData.get("timezone"));
  if (!zone) return { ok: false, message: "Pick a time zone from the list." };
  db.update(students).set({ timezone: zone, timezoneSet: true }).where(eq(students.id, student.id)).run();
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/** Closes the first-run checklist on Home. */
export async function hideSetupChecklist(): Promise<ActionResult> {
  const student = await requireStudent();
  db.update(students).set({ setupHidden: true }).where(eq(students.id, student.id)).run();
  refreshEverywhere();
  return { ok: true, message: "Hidden" };
}

/**
 * Settings → Grades & GPA: the student's letter cutoffs and GPA points. A course whose syllabus gave its
 * own cutoffs keeps them; this scale is used for every other course, so a change can't take away a letter such a
 * course is aiming for.
 */
export async function saveGradeScale(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("scale") ?? ""));
  } catch {
    return { ok: false, message: "That scale couldn't be read. Reload the page and try again." };
  }
  const check = checkGradeScale(raw);
  if (!check.ok) return { ok: false, message: check.message };

  const letters = new Set(check.rows.map((r) => r.letter));
  const mine = db.query.courses.findMany({ where: eq(courses.studentId, student.id), with: { scale: true } }).sync();
  const stranded = mine.find(
    (c) => c.scale.length === 0 && !!c.targetGrade && !isPassTarget(c.targetGrade) && !letters.has(c.targetGrade),
  );
  if (stranded)
    return {
      ok: false,
      message: `${stranded.code} is aiming for ${stranded.targetGrade}, which isn't in this scale. Change its target first, or keep that letter.`,
    };

  const isDefault = JSON.stringify(check.rows) === JSON.stringify(DEFAULT_SCALE_ROWS);
  saveStudentScale(db, student.id, isDefault ? null : check.rows);
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/**
 * Settings → Grades & GPA: the cumulative GPA from before the courses tracked here, and the graded credits
 * it is based on. Both empty removes it.
 */
export async function savePriorGpa(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = parsePriorGpa(formData.get("priorGpa"), formData.get("priorCredits"));
  if (!parsed.ok) return { ok: false, message: parsed.message };
  db.update(students)
    .set({ priorGpa: parsed.prior?.gpa ?? null, priorCredits: parsed.prior?.credits ?? null })
    .where(eq(students.id, student.id))
    .run();
  refreshEverywhere();
  return { ok: true, message: parsed.prior ? "Saved" : "Removed" };
}

/**
 * Settings → Grades & GPA: the honors levels (the student's own list, none, or the suggested ones when the field
 * is "null").
 */
export async function saveHonors(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  let input: unknown;
  try {
    input = JSON.parse(String(formData.get("honors") ?? "null"));
  } catch {
    return { ok: false, message: "Enter the honors levels again." };
  }
  const honors = checkHonors(input);
  if (!honors.ok) return { ok: false, message: honors.message };
  db.update(students).set({ honorsCutoffs: honors.levels }).where(eq(students.id, student.id)).run();
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/** Settings → Grades & GPA: the total credits needed to graduate, graded and pass/fail together. Empty removes it. */
export async function saveCreditsRequired(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const raw = String(formData.get("creditsRequired") ?? "").trim();
  let creditsRequired: number | null = null;
  if (raw !== "") {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 400)
      return { ok: false, message: "Credits to graduate: a whole number from 1 to 400." };
    creditsRequired = n;
  }
  db.update(students).set({ creditsRequired }).where(eq(students.id, student.id)).run();
  refreshEverywhere();
  return { ok: true, message: creditsRequired === null ? "Removed" : "Saved" };
}

const goalsSchema = z.array(z.object({ courseId: z.string().min(1), goal: z.string().min(1).max(8) })).max(60);

/**
 * Saves the goal letters the student picked on the "Set your goals" prompt. Each one is checked against that course's
 * scale; Pass makes the course pass/fail. Courses left out of the list keep what they have.
 */
export async function setCourseGoals(entries: { courseId: string; goal: string }[]): Promise<ActionResult> {
  const student = await requireStudent();
  const parsed = goalsSchema.safeParse(entries);
  if (!parsed.success) return { ok: false, message: "Those goals couldn't be read." };
  const fallback = toLetterScale(studentScale(db, student.id));
  let saved = 0;
  for (const { courseId, goal } of parsed.data) {
    if (!ownsCourse(student.id, courseId)) continue;
    const scale = scaleFor(
      db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).all(),
      fallback,
    );
    if (!isValidTarget(goal, scale)) return { ok: false, message: `${goal} isn't on that course's grade scale.` };
    db.update(courses)
      .set({
        targetGrade: goal,
        goalSetAt: new Date(),
        ...(isPassTarget(goal) ? { gradedCredits: null } : {}),
      })
      .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
      .run();
    saved++;
  }
  refreshEverywhere();
  return { ok: true, message: saved === 1 ? "Goal saved" : `${saved} goals saved` };
}

/**
 * The student says the course is finished and graded: the teacher gave a final mark (a letter from the course's scale,
 * or Pass / Fail), whether or not every assignment was scored. That mark is what the course shows and counts from then on
 * (see loadFinalGrades). The percent is optional and only used to compare with the calculated grade.
 */
export async function markCourseCompleted(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const student = await requireStudent();
  const courseId = String(formData.get("courseId") ?? "");
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };

  const finalGrade = String(formData.get("finalGrade") ?? "").trim();
  const storedRows = db.select().from(gradeScaleEntries).where(eq(gradeScaleEntries.courseId, courseId)).all();
  const scale = scaleFor(storedRows, toLetterScale(studentScale(db, student.id)));
  if (!finalGrade || !(isValidTarget(finalGrade, scale) || finalGrade === "Fail"))
    return { ok: false, message: "Choose the final grade your teacher gave." };

  const raw = formData.get("finalPercent");
  const text = typeof raw === "string" ? raw.trim() : "";
  let finalPercent: number | null = null;
  if (text) {
    const n = Number(text);
    if (!Number.isFinite(n) || n < 0 || n > 150)
      return { ok: false, message: "The final percent must be from 0 to 150." };
    finalPercent = n;
  }

  db.update(courses)
    .set({ completedAt: new Date(), finalGrade, finalPercent })
    .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
    .run();
  refreshEverywhere();
  return { ok: true, message: "Saved" };
}

/** Undo "completed and graded": the course goes back to its live, calculated grade. */
export async function reopenCourse(courseId: string): Promise<ActionResult> {
  const student = await requireStudent();
  if (!courseId || !ownsCourse(student.id, courseId)) return { ok: false, message: "Course not found." };
  db.update(courses)
    .set({ completedAt: null, finalGrade: null, finalPercent: null })
    .where(and(eq(courses.id, courseId), eq(courses.studentId, student.id)))
    .run();
  refreshEverywhere();
  return { ok: true, message: "Reopened" };
}
