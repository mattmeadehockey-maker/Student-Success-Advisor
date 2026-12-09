/**
 * The review-screen model: Gemini's extraction turned into editable rows,
 * matched against what the course already has, with dates resolved.
 *
 * Pure and dependency-light so the client review screen can re-run it as the
 * student edits (for example, changing the term start date moves every
 * "Week N" date that hasn't been hand-edited).
 */

import { isValidTarget } from "@/shared/grades/scale";
import { isValidTime, isValidYmd, resolveTermWeek, WEEKDAYS, type Weekday } from "@/shared/lib/dates";
import { sameCategory, sameWork, suggestCategory } from "@/features/courses/syllabus/filing";
import { normalizeTitle } from "@/shared/lib/text";
import type { ExtractedDate, SyllabusExtraction } from "./extraction-schema";
import { DEFAULT_GRADE_SCALE } from "@/shared/config";

export type KeyDateType = "exam" | "no-class" | "other";
export type GradingMode = "weighted" | "points";

export interface DraftDate {
  /** "YYYY-MM-DD" or null when unknown. */
  date: string | null;
  /** "HH:MM" or null (assignments default to 23:59). */
  time: string | null;
  /** Set when the syllabus gave "Week N"; the date follows the term start. */
  relative: { week: number; weekday: Weekday | null } | null;
  /** As written in the syllabus. */
  text: string | null;
  /** The student changed the date by hand; stop following the term start. */
  edited: boolean;
}

export interface DraftCategory {
  key: string;
  name: string;
  weight: number | null;
  dropLowest: number;
  quote: string | null;
  /** Category already in the course with the same name; it will be updated. */
  existingId: string | null;
  include: boolean;
}

export interface DraftAssignment {
  key: string;
  title: string;
  categoryKey: string | null;
  due: DraftDate;
  points: number | null;
  isExtraCredit: boolean;
  quote: string | null;
  /** Assignment already in the course with the same title; not re-imported. */
  existingId: string | null;
  include: boolean;
}

/**
 * Work the course already has (usually from Canvas), and which of the
 * syllabus's categories it should count in. The syllabus decides how grades
 * are calculated; this only files existing work there. Scores, points and
 * dates are never touched.
 */
export interface DraftRefile {
  assignmentId: string;
  title: string;
  points: number;
  score: number | null;
  /** The category it is in now, if any. */
  fromCategory: string | null;
  /** The draft category to move it to, or null to leave it where it is. */
  categoryKey: string | null;
}

export interface DraftKeyDate {
  key: string;
  title: string;
  type: KeyDateType;
  date: DraftDate;
  quote: string | null;
  existing: boolean;
  include: boolean;
}

export interface DraftRule {
  key: string;
  description: string;
  quote: string | null;
  existing: boolean;
  include: boolean;
}

export interface DraftCourse {
  code: string;
  name: string;
  instructor: string;
  term: string;
  termStartDate: string;
  /** A letter from the scale, or "Pass" for pass/fail. Empty until the student chooses one. */
  targetGrade: string;
  /** Percent that passes, for a "Pass" target; null = the scale's lowest passing letter. */
  passingPercent: number | null;
}

export interface SyllabusDraft {
  /** Existing course this syllabus updates, or null to create a course. */
  courseId: string | null;
  course: DraftCourse;
  gradingMode: GradingMode;
  categories: DraftCategory[];
  useScale: boolean;
  gradeScale: { letter: string; minPercent: number }[];
  assignments: DraftAssignment[];
  /** Existing work to file into the categories above. Empty for a new course. */
  refile: DraftRefile[];
  keyDates: DraftKeyDate[];
  rules: DraftRule[];
  warnings: string[];
}

/** What the review needs to know about an existing course. */
export interface ExistingCourse {
  id: string;
  code: string;
  name: string;
  instructor: string | null;
  term: string;
  termStartDate: string;
  /** The course's goal, or null while the student has not chosen one. */
  targetGrade: string | null;
  passingPercent: number | null;
  gradingMode: GradingMode;
  categories: { id: string; name: string }[];
  assignments: {
    id: string;
    title: string;
    categoryId: string | null;
    pointsPossible: number;
    score: number | null;
    /** Listed by Canvas (as opposed to typed in or imported from an earlier syllabus). */
    fromCanvas: boolean;
  }[];
  keyDates: { title: string; date: string }[];
  rules: { description: string }[];
}

export { normalizeTitle };

function draftDate(spec: ExtractedDate, termStartDate: string): DraftDate {
  const time = isValidTime(spec.time) ? spec.time : null;
  if (isValidYmd(spec.date))
    return {
      date: spec.date,
      time,
      relative: null,
      text: spec.text,
      edited: false,
    };
  if (spec.week != null && spec.week >= 1 && spec.week <= 30) {
    const weekday = spec.weekday && WEEKDAYS.includes(spec.weekday) ? spec.weekday : null;
    const relative = { week: spec.week, weekday };
    const date = isValidYmd(termStartDate) ? resolveTermWeek(termStartDate, spec.week, weekday) : null;
    return { date, time, relative, text: spec.text, edited: false };
  }
  return { date: null, time, relative: null, text: spec.text, edited: false };
}

export function buildDraft(extraction: SyllabusExtraction, existing: ExistingCourse | null): SyllabusDraft {
  const x = extraction;
  const termStartDate = existing?.termStartDate ?? (isValidYmd(x.course.termStartDate) ? x.course.termStartDate : "");

  // A syllabus category takes over the course's category of the same name; failing that, one that is
  // plainly the same written differently ("Case Studies" for "Cases"). Each is taken over once.
  const takenCategory = new Set<string>();
  const matchedCategory: (string | null)[] = x.categories.map(() => null);
  const exact = new Map(existing?.categories.map((c) => [normalizeTitle(c.name), c.id]));
  x.categories.forEach((c, i) => {
    const id = exact.get(normalizeTitle(c.name));
    if (id && !takenCategory.has(id)) {
      matchedCategory[i] = id;
      takenCategory.add(id);
    }
  });
  x.categories.forEach((c, i) => {
    if (matchedCategory[i]) return;
    const close = (existing?.categories ?? []).filter((e) => !takenCategory.has(e.id) && sameCategory(c.name, e.name));
    if (close.length === 1) {
      matchedCategory[i] = close[0].id;
      takenCategory.add(close[0].id);
    }
  });
  const categories: DraftCategory[] = x.categories.map((c, i) => ({
    key: `cat-${i}`,
    name: c.name.trim(),
    weight: c.weightPercent,
    dropLowest: Math.max(0, Math.round(c.dropLowest)),
    quote: c.sourceQuote,
    existingId: matchedCategory[i],
    include: true,
  }));
  const categoryKeyByName = new Map(categories.map((c) => [normalizeTitle(c.name), c.key]));
  const keyByExistingCategory = new Map(categories.filter((c) => c.existingId).map((c) => [c.existingId!, c.key]));

  // Canvas already lists this course's work, so a syllabus line for something it has ("Assignment 8",
  // "IPR") or for a category it already fills would only duplicate it and starts unchecked. Lines for
  // a category Canvas has nothing in yet (the final exam, participation) start checked: work still to come.
  const canvasHasWork = !!existing?.assignments.some((a) => a.fromCanvas);

  const existingAssignment = new Map(existing?.assignments.map((a) => [normalizeTitle(a.title), a.id]));
  const matchesCanvas = (title: string) =>
    !!existing?.assignments.some((e) => e.fromCanvas && sameWork(title, e.title));
  const assignments: DraftAssignment[] = x.assignments.map((a, i) => {
    const existingId = existingAssignment.get(normalizeTitle(a.title)) ?? null;
    return {
      key: `asg-${i}`,
      title: a.title.trim(),
      categoryKey: a.category ? (categoryKeyByName.get(normalizeTitle(a.category)) ?? null) : null,
      due: draftDate(a.due, termStartDate),
      points: a.pointsPossible != null && a.pointsPossible >= 0 ? a.pointsPossible : null,
      isExtraCredit: a.isExtraCredit,
      quote: a.sourceQuote,
      existingId,
      include: !existingId && !(canvasHasWork && matchesCanvas(a.title)),
    };
  });

  // File what the course already has into the syllabus's categories. Work already in a
  // category of the same name stays; otherwise the best match by title or Canvas group.
  const categoryNameById = new Map(existing?.categories.map((c) => [c.id, c.name]));
  const draftCategories = categories.map((c) => ({ id: c.key, name: c.name }));
  const refile: DraftRefile[] = (existing?.assignments ?? []).map((a) => {
    const fromCategory = a.categoryId ? (categoryNameById.get(a.categoryId) ?? null) : null;
    const sameName = fromCategory ? categoryKeyByName.get(normalizeTitle(fromCategory)) : undefined;
    // Work in a category the syllabus took over stays in it; otherwise the syllabus line for the
    // same work ("Pre-course survey" under Admin) says where it goes, then the best guess.
    const takenOver = a.categoryId ? keyByExistingCategory.get(a.categoryId) : undefined;
    const line = assignments.find((l) => l.categoryKey && sameWork(l.title, a.title));
    return {
      assignmentId: a.id,
      title: a.title.trim(),
      points: a.pointsPossible,
      score: a.score,
      fromCategory,
      categoryKey:
        sameName ?? takenOver ?? line?.categoryKey ?? suggestCategory(a.title, fromCategory, draftCategories),
    };
  });

  const existingKeyDates = new Set(existing?.keyDates.map((k) => `${normalizeTitle(k.title)}|${k.date}`));
  const keyDates: DraftKeyDate[] = x.keyDates.map((k, i) => {
    const date = draftDate(k.date, termStartDate);
    const isExisting = existingKeyDates.has(`${normalizeTitle(k.title)}|${date.date}`);
    return {
      key: `kd-${i}`,
      title: k.title.trim(),
      type: k.type,
      date,
      quote: k.sourceQuote,
      existing: isExisting,
      include: !isExisting,
    };
  });

  const existingRules = new Set(existing?.rules.map((r) => normalizeTitle(r.description)));
  const rules: DraftRule[] = x.rules.map((r, i) => {
    const isExisting = existingRules.has(normalizeTitle(r.description));
    return {
      key: `rule-${i}`,
      description: r.description.trim(),
      quote: r.sourceQuote,
      existing: isExisting,
      include: !isExisting,
    };
  });

  const gradeScale = x.gradeScale
    .filter((s) => s.letter.trim() && s.minPercent >= 0 && s.minPercent <= 100)
    .map((s) => ({ letter: s.letter.trim(), minPercent: s.minPercent }))
    .sort((a, b) => b.minPercent - a.minPercent);

  // Work Canvas already has in a category stands in for that category's syllabus lines.
  if (canvasHasWork) {
    const filled = new Set(refile.map((r) => r.categoryKey).filter((k): k is string => !!k));
    for (const a of assignments) if (a.categoryKey && filled.has(a.categoryKey)) a.include = false;
  }

  return {
    courseId: existing?.id ?? null,
    course: existing
      ? {
          code: existing.code,
          name: existing.name,
          instructor: existing.instructor ?? x.course.instructor ?? "",
          term: existing.term,
          termStartDate,
          targetGrade: existing.targetGrade ?? "",
          passingPercent: existing.passingPercent,
        }
      : {
          code: x.course.code?.trim() ?? "",
          name: x.course.name?.trim() ?? "",
          instructor: x.course.instructor?.trim() ?? "",
          term: x.course.term?.trim() ?? "",
          termStartDate,
          targetGrade: "",
          passingPercent: null,
        },
    gradingMode: x.gradingMode,
    categories,
    useScale: gradeScale.length > 0,
    gradeScale,
    assignments,
    refile,
    keyDates,
    rules,
    warnings:
      canvasHasWork && x.assignments.length > 0
        ? [
            "Canvas already lists some of this course's work. Syllabus lines that match it start unchecked so nothing is added twice; the rest (not in Canvas yet) are ticked so they count as work still to come.",
            ...x.warnings,
          ]
        : x.warnings,
  };
}

/** Moves every term-relative date that hasn't been hand-edited to follow a new term start. */
export function withTermStart(draft: SyllabusDraft, termStartDate: string): SyllabusDraft {
  const move = (d: DraftDate): DraftDate =>
    d.relative && !d.edited
      ? {
          ...d,
          date: isValidYmd(termStartDate) ? resolveTermWeek(termStartDate, d.relative.week, d.relative.weekday) : null,
        }
      : d;
  return {
    ...draft,
    course: { ...draft.course, termStartDate },
    assignments: draft.assignments.map((a) => ({ ...a, due: move(a.due) })),
    keyDates: draft.keyDates.map((k) => ({ ...k, date: move(k.date) })),
  };
}

/** The letters the target grade can be chosen from. */
export function draftLetters(draft: SyllabusDraft): readonly { letter: string; minPercent: number }[] {
  return draft.useScale && draft.gradeScale.length > 0 ? draft.gradeScale : DEFAULT_GRADE_SCALE;
}

/** A short note on where a date came from, or null when it was stated outright. */
export function dateNote(d: DraftDate): string | null {
  if (!d.relative || d.edited) return null;
  const from = d.text ? `“${d.text}”` : `Week ${d.relative.week}`;
  return d.relative.weekday ? `From ${from}` : `From ${from}; day not given, assumed Friday`;
}

export interface DraftIssues {
  /** Must be fixed before importing. */
  errors: string[];
  /** Worth a look, but importing is allowed. */
  warnings: string[];
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function checkDraft(draft: SyllabusDraft): DraftIssues {
  const errors: string[] = [];
  const warnings: string[] = [];
  const c = draft.course;

  if (!draft.courseId) {
    if (!c.code.trim()) errors.push("Enter a course code.");
    if (!c.name.trim()) errors.push("Enter a course name.");
  }
  if (!isValidYmd(c.termStartDate)) errors.push("Enter the semester start date.");
  if (!isValidTarget(c.targetGrade, draftLetters(draft)))
    errors.push("Choose a goal grade for this course (a letter from the scale, or Pass / Fail).");
  if (c.passingPercent !== null && !(c.passingPercent >= 0 && c.passingPercent <= 100))
    errors.push("Passing grade must be a percent from 0 to 100.");

  if (draft.useScale) {
    const letters = draft.gradeScale.map((s) => s.letter.trim());
    if (letters.some((l) => !l)) errors.push("Every grade-scale row needs a letter.");
    if (new Set(letters).size !== letters.length) errors.push("Grade-scale letters must be unique.");
    if (draft.gradeScale.some((s) => !(s.minPercent >= 0 && s.minPercent <= 100)))
      errors.push("Grade-scale cutoffs must be between 0 and 100.");
  }

  const cats = draft.categories.filter((x) => x.include);
  const names = cats.map((x) => normalizeTitle(x.name));
  if (names.some((n) => !n)) errors.push("Every category needs a name.");
  if (new Set(names).size !== names.length) errors.push("Category names must be unique.");
  if (cats.some((x) => !Number.isInteger(x.dropLowest) || x.dropLowest < 0))
    errors.push("“Drop lowest” must be a whole number, 0 or more.");

  if (draft.gradingMode === "weighted") {
    if (cats.some((x) => x.weight != null && !(x.weight >= 0 && x.weight <= 100)))
      errors.push("Category weights must be between 0 and 100.");
    const unweighted = cats.filter((x) => x.weight == null).length;
    if (unweighted)
      warnings.push(
        `${plural(unweighted, "category has", "categories have")} no weight and won't count until you add one.`,
      );
    const total = cats.reduce((s, x) => s + (x.weight ?? 0), 0);
    if (cats.length && Math.abs(total - 100) > 0.01)
      warnings.push(`Category weights add up to ${Math.round(total * 100) / 100}%, not 100%.`);
  }

  const asg = draft.assignments.filter((a) => a.include);
  if (asg.some((a) => !a.title.trim())) errors.push("Every assignment needs a title.");
  if (asg.some((a) => a.due.date != null && !isValidYmd(a.due.date)))
    errors.push("Some assignment due dates aren't valid dates.");
  if (asg.some((a) => a.due.time != null && !isValidTime(a.due.time)))
    errors.push("Some due times aren't valid (use HH:MM).");
  if (asg.some((a) => a.points != null && !(a.points >= 0))) errors.push("Points can't be negative.");
  if (draft.gradingMode === "points") {
    const missing = asg.filter((a) => a.points == null && !a.isExtraCredit).length;
    if (missing)
      errors.push(
        `Enter points for ${plural(missing, "assignment")} (needed for a points-based course), or uncheck them.`,
      );
  }

  const includedKeys = new Set(cats.map((x) => x.key));
  const noDate = asg.filter((a) => !a.due.date).length;
  if (noDate)
    warnings.push(
      `${plural(noDate, "assignment has", "assignments have")} no due date; they won't appear on the calendar.`,
    );
  if (draft.gradingMode === "weighted") {
    const uncategorized = asg.filter((a) => !a.categoryKey || !includedKeys.has(a.categoryKey)).length;
    if (uncategorized)
      warnings.push(
        `${plural(uncategorized, "assignment has", "assignments have")} no category and won't count toward the grade.`,
      );
  }
  if (draft.gradingMode === "weighted") {
    const stay = draft.refile.filter(
      (r) => r.points > 0 && (!r.categoryKey || !includedKeys.has(r.categoryKey)),
    ).length;
    if (stay)
      warnings.push(
        `${plural(stay, "existing item")} with points ${stay === 1 ? "isn't" : "aren't"} filed into a syllabus category and keep${stay === 1 ? "s" : ""} the category ${stay === 1 ? "it has" : "they have"} now. Check the Existing work tab.`,
      );
  }
  const assumed = [...asg.map((a) => a.due), ...draft.keyDates.filter((k) => k.include).map((k) => k.date)].filter(
    (d) => d.relative && !d.edited && !d.relative.weekday,
  ).length;
  if (assumed)
    warnings.push(`${plural(assumed, "date was", "dates were")} given only as a week number; Friday was assumed.`);

  const kds = draft.keyDates.filter((k) => k.include);
  if (kds.some((k) => !k.title.trim())) errors.push("Every key date needs a title.");
  if (kds.some((k) => !isValidYmd(k.date.date))) errors.push("Every included key date needs a date.");
  if (draft.rules.some((r) => r.include && !r.description.trim())) errors.push("Every rule needs a description.");

  return { errors, warnings };
}
