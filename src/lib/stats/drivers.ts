/**
 * Section 3, "What drives your grades": patterns in the scores that point at habits worth changing.
 *
 * Six views, all built on the shared rules (src/lib/stats/shared.ts): exam vs homework, the cost of
 * heavy weeks, bouncing back after a low score, one course's load spilling into another, an early
 * warning before exams, and what the journal says about the week after an entry.
 *
 * Every comparison needs a minimum number of scores on each side (DRIVER_MIN_GROUP); a group smaller
 * than that is reported as null so the screen can say "not enough yet" instead of a shaky number.
 * Nothing here proves cause. These are patterns.
 */

import { addDays, formatDay, ymdInTz } from "@/lib/dates";
import { isExamTitle, weekLoad } from "@/lib/plan/load";
import {
  DRIVER_MIN_GROUP,
  EARLY_WARNING_BAND,
  EARLY_WARNING_DROP,
  EARLY_WARNING_MIN_BEFORE,
  EXAM_HOMEWORK_MIN_EXAMS,
  EXAM_HOMEWORK_MIN_HOMEWORK,
  JOURNAL_WINDOW_DAYS,
  SPILLOVER_CLEAR_GAP,
} from "./constants";
import type { JournalEntryView } from "./journal-view";
import { allInsightItems, mean, median, insightItems, weekOfSemester, type ScoredItemContext } from "./shared";
import { semesterArc } from "./trajectory";
import type { ScoredItem, StatsCourse } from "./types";

/** An average and how many scores it is built from. */
export interface GroupAvg {
  avg: number;
  n: number;
}

function groupOf(values: readonly number[]): GroupAvg | null {
  const m = mean(values);
  return m === null ? null : { avg: m, n: values.length };
}

/** Counted in the averages below: extra credit is left out so a bonus never looks like a good week. */
const regular = (items: readonly ScoredItem[]) => items.filter((i) => !i.isExtraCredit);

interface CourseRef {
  courseId: string;
  code: string;
  name: string;
  color: string;
}

const ref = (c: StatsCourse): CourseRef => ({ courseId: c.id, code: c.code, name: c.name, color: c.color });

const points = (n: number) => `${(Math.round(Math.abs(n) * 10) / 10).toFixed(1)} pts`;

// ---------------------------------------------------------------------------
// Exam vs homework

export interface ExamHomeworkRow extends CourseRef {
  exam: GroupAvg;
  homework: GroupAvg;
  /** Exam average minus homework average; negative = exams score lower. */
  gap: number;
}

export interface ExamHomework {
  rows: ExamHomeworkRow[];
  overall: { exam: GroupAvg; homework: GroupAvg; gap: number } | null;
  takeaway: string | null;
  /** How many scores the comparison uses (exams and homework). */
  sample: number;
}

export function examVsHomework(courses: readonly StatsCourse[], ctx: ScoredItemContext): ExamHomework {
  const rows: ExamHomeworkRow[] = [];
  const allExam: number[] = [];
  const allHomework: number[] = [];
  for (const course of courses) {
    const items = regular(insightItems(course, ctx));
    const exam = items.filter((i) => i.type === "exam").map((i) => i.percent);
    const homework = items.filter((i) => i.type === "homework").map((i) => i.percent);
    allExam.push(...exam);
    allHomework.push(...homework);
    if (exam.length >= EXAM_HOMEWORK_MIN_EXAMS && homework.length >= EXAM_HOMEWORK_MIN_HOMEWORK) {
      const e = groupOf(exam)!;
      const h = groupOf(homework)!;
      rows.push({ ...ref(course), exam: e, homework: h, gap: e.avg - h.avg });
    }
  }
  rows.sort((a, b) => a.gap - b.gap);

  const overall =
    allExam.length >= 2 && allHomework.length >= DRIVER_MIN_GROUP
      ? {
          exam: groupOf(allExam)!,
          homework: groupOf(allHomework)!,
          gap: mean(allExam)! - mean(allHomework)!,
        }
      : null;

  let takeaway: string | null = null;
  if (overall) {
    takeaway =
      Math.abs(overall.gap) < 1
        ? "Your exams and homework score about the same."
        : `Exams run ${points(overall.gap)} ${overall.gap < 0 ? "below" : "above"} homework.`;
  }
  // 0 when there is nothing to show, so the box says "not enough data" instead of claiming confidence.
  const sample = rows.length > 0 || overall ? allExam.length + allHomework.length : 0;
  return { rows, overall, takeaway, sample };
}

// ---------------------------------------------------------------------------
// Crunch penalty

export interface Crunch {
  /** Average score on work due in heavy weeks (the Calendar's rule), or null with too few scores. */
  heavy: GroupAvg | null;
  light: GroupAvg | null;
  /** Heavy minus light; negative = heavy weeks cost points. */
  gap: number | null;
  /** How many weeks of the semester are heavy. */
  heavyWeeks: number;
  takeaway: string | null;
  sample: number;
}

/** `examDates` are the courses' exam key dates, which the Calendar counts toward heavy weeks. */
export function crunchPenalty(
  courses: readonly StatsCourse[],
  examDates: readonly string[],
  ctx: ScoredItemContext,
): Crunch {
  const arc = semesterArc(courses, examDates, ctx);
  const heavyWeeks = new Set(arc.weeks.filter((w) => w.heavy).map((w) => w.week));
  const heavy: number[] = [];
  const light: number[] = [];
  for (const s of regular(allInsightItems(courses, ctx))) {
    if (s.week === null) continue;
    (heavyWeeks.has(s.week) ? heavy : light).push(s.percent);
  }
  const enough = heavy.length >= DRIVER_MIN_GROUP && light.length >= DRIVER_MIN_GROUP;
  const h = enough ? groupOf(heavy) : null;
  const l = enough ? groupOf(light) : null;
  const gap = h && l ? h.avg - l.avg : null;
  let takeaway: string | null = null;
  if (gap !== null) {
    takeaway =
      Math.abs(gap) < 1
        ? "Heavy weeks haven't changed your scores."
        : `Work due in heavy weeks scores ${points(gap)} ${gap < 0 ? "lower" : "higher"}.`;
  }
  return {
    heavy: h,
    light: l,
    gap,
    heavyWeeks: heavyWeeks.size,
    takeaway,
    sample: enough ? heavy.length + light.length : 0,
  };
}

// ---------------------------------------------------------------------------
// Bounce-back

export interface BounceRow extends CourseRef {
  /** How many times a score fell below the course average and was followed by another score. */
  times: number;
  /** Average change from that low score to the next one. */
  change: number;
}

export interface BounceBack {
  rows: BounceRow[];
  best: BounceRow | null;
  weakest: BounceRow | null;
  takeaway: string | null;
  sample: number;
}

export function bounceBack(courses: readonly StatsCourse[], ctx: ScoredItemContext): BounceBack {
  const rows: BounceRow[] = [];
  let sample = 0;
  for (const course of courses) {
    const items = regular(insightItems(course, ctx));
    const average = mean(items.map((i) => i.percent));
    if (average === null) continue;
    sample += items.length;
    const changes: number[] = [];
    for (let i = 0; i < items.length - 1; i++) {
      if (items[i].percent < average) changes.push(items[i + 1].percent - items[i].percent);
    }
    if (changes.length >= DRIVER_MIN_GROUP)
      rows.push({ ...ref(course), times: changes.length, change: mean(changes)! });
  }
  rows.sort((a, b) => b.change - a.change);
  const best = rows[0] ?? null;
  const weakest = rows.length > 1 ? rows[rows.length - 1] : null;
  let takeaway: string | null = null;
  if (best) {
    const signed = (n: number) => `${n >= 0 ? "+" : "−"}${points(n)}`;
    takeaway = weakest
      ? `You bounce back best in ${best.code} (${signed(best.change)} after a low score) and least in ${weakest.code} (${signed(weakest.change)}).`
      : `After a low score in ${best.code}, your next one changes by ${signed(best.change)} on average.`;
  }
  return { rows, best, weakest, takeaway, sample: rows.length > 0 ? sample : 0 };
}

// ---------------------------------------------------------------------------
// Spillover

export interface SpilloverPair {
  from: CourseRef;
  to: CourseRef;
  /** The "to" course's scores in weeks when the "from" course is loaded. */
  loaded: GroupAvg;
  other: GroupAvg;
  /** Loaded minus other; negative = the other course suffers. */
  gap: number;
}

export interface Spillover {
  /** The two pairs with the biggest gaps that meet the minimum sample. */
  pairs: SpilloverPair[];
  takeaway: string | null;
  sample: number;
}

/**
 * A course is "loaded" in a week when it has an exam due, or more estimated hours of work due than in
 * its usual week (above that course's median). The Calendar's heavy-week rule looks at the whole
 * schedule, so it can't say which course is the busy one; this does.
 */
export function loadedWeeks(course: StatsCourse, ctx: ScoredItemContext): Set<number> {
  const start = ctx.semesterStart;
  const out = new Set<number>();
  if (!start) return out;
  const byWeek = new Map<number, StatsCourse["items"]>();
  for (const item of course.items) {
    if (!item.dueAt || item.status === "excused") continue;
    const week = weekOfSemester(ymdInTz(item.dueAt, ctx.timeZone), start);
    byWeek.set(week, [...(byWeek.get(week) ?? []), item]);
  }
  const loads = new Map([...byWeek].map(([week, items]) => [week, weekLoad(items)]));
  const typical = median([...loads.values()].map((l) => l.hours));
  for (const [week, load] of loads) {
    if (load.exams > 0 || (typical !== null && load.hours > typical)) out.add(week);
  }
  return out;
}

export function spillover(courses: readonly StatsCourse[], ctx: ScoredItemContext): Spillover {
  const scores = new Map(courses.map((c) => [c.id, regular(insightItems(c, ctx)).filter((s) => s.week !== null)]));
  const all: SpilloverPair[] = [];
  for (const from of courses) {
    const weeks = loadedWeeks(from, ctx);
    if (weeks.size === 0) continue;
    for (const to of courses) {
      if (to.id === from.id) continue;
      const mine = scores.get(to.id) ?? [];
      const loaded = mine.filter((s) => weeks.has(s.week!)).map((s) => s.percent);
      const other = mine.filter((s) => !weeks.has(s.week!)).map((s) => s.percent);
      if (loaded.length < DRIVER_MIN_GROUP || other.length < DRIVER_MIN_GROUP) continue;
      const l = groupOf(loaded)!;
      const o = groupOf(other)!;
      all.push({ from: ref(from), to: ref(to), loaded: l, other: o, gap: l.avg - o.avg });
    }
  }
  all.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap) || a.from.code.localeCompare(b.from.code));
  const pairs = all.slice(0, 2);

  let takeaway: string | null = null;
  const top = pairs[0];
  if (top) {
    takeaway =
      Math.abs(top.gap) < SPILLOVER_CLEAR_GAP
        ? "No course's busy weeks clearly affect your other courses."
        : `Your ${top.to.code} scores run ${points(top.gap)} ${top.gap < 0 ? "lower" : "higher"} in weeks when ${top.from.code} is loaded.`;
  }
  // The scores the shown pairs compare (each course counted once).
  const shown = new Set(pairs.flatMap((p) => [p.to.courseId]));
  return { pairs, takeaway, sample: [...shown].reduce((s, id) => s + (scores.get(id)?.length ?? 0), 0) };
}

// ---------------------------------------------------------------------------
// Early warning

export interface EarlyExam {
  title: string;
  /** Average of the quizzes and homework due before it. */
  before: GroupAvg;
  score: number;
  /** Exam score minus that average. */
  diff: number;
  /** Within EARLY_WARNING_BAND points: the quizzes and homework predicted the exam. */
  predicted: boolean;
}

export interface EarlyWarningRow extends CourseRef {
  exams: EarlyExam[];
  /** The last 3 quiz scores, oldest first, when they fell by EARLY_WARNING_DROP points or more. */
  quizSlide: { scores: number[]; drop: number } | null;
  /** The next exam, from the course's key dates or an ungraded exam-like item due today or later. */
  upcomingExam: { title: string; date: string } | null;
  /** Quizzes are sliding and an exam is coming up. */
  warning: boolean;
}

export interface ExamDateRef {
  courseId: string;
  title: string;
  date: string;
}

export interface EarlyWarning {
  rows: EarlyWarningRow[];
  /** Exams compared, and how many of them the earlier work predicted. */
  examsChecked: number;
  examsPredicted: number;
  takeaway: string | null;
  sample: number;
}

export function earlyWarning(
  courses: readonly StatsCourse[],
  examKeyDates: readonly ExamDateRef[],
  ctx: ScoredItemContext,
  now: Date,
): EarlyWarning {
  const today = ymdInTz(now, ctx.timeZone);
  const rows: EarlyWarningRow[] = [];
  let examsChecked = 0;
  let examsPredicted = 0;
  let sample = 0;

  for (const course of courses) {
    const items = regular(insightItems(course, ctx));
    const prep = items.filter((i) => i.type === "quiz" || i.type === "homework");

    const exams: EarlyExam[] = [];
    for (const exam of items.filter((i) => i.type === "exam" && i.day !== null)) {
      const before = prep.filter((i) => i.day !== null && i.day < exam.day!);
      if (before.length < EARLY_WARNING_MIN_BEFORE) continue;
      const b = groupOf(before.map((i) => i.percent))!;
      const diff = exam.percent - b.avg;
      exams.push({
        title: exam.title,
        before: b,
        score: exam.percent,
        diff,
        predicted: Math.abs(diff) <= EARLY_WARNING_BAND,
      });
    }
    examsChecked += exams.length;
    examsPredicted += exams.filter((e) => e.predicted).length;
    if (exams.length > 0) sample += exams.length + prep.length;

    const quizzes = items.filter((i) => i.type === "quiz").map((i) => i.percent);
    const last3 = quizzes.slice(-3);
    const drop = last3.length === 3 ? last3[0] - last3[2] : 0;
    const quizSlide = last3.length === 3 && drop >= EARLY_WARNING_DROP ? { scores: last3, drop } : null;

    // The earliest exam still ahead: a key date of type exam, or an ungraded item that looks like one.
    const ahead: { title: string; date: string }[] = examKeyDates
      .filter((k) => k.courseId === course.id && k.date >= today)
      .map((k) => ({ title: k.title, date: k.date }));
    for (const item of course.items) {
      if (!item.dueAt || item.score !== null || item.status === "excused" || item.status === "missing") continue;
      const date = ymdInTz(item.dueAt, ctx.timeZone);
      const looksLikeExam = isExamTitle(item.title) || isExamTitle(item.categoryName);
      if (looksLikeExam && date >= today) ahead.push({ title: item.title, date });
    }
    ahead.sort((a, b) => a.date.localeCompare(b.date));
    const upcomingExam = ahead[0] ?? null;

    if (exams.length > 0 || quizSlide) {
      rows.push({
        ...ref(course),
        exams,
        quizSlide,
        upcomingExam,
        warning: quizSlide !== null && upcomingExam !== null,
      });
    }
    if (exams.length === 0 && quizSlide) sample += quizzes.length;
  }
  rows.sort((a, b) => Number(b.warning) - Number(a.warning) || a.code.localeCompare(b.code));

  let takeaway: string | null = null;
  const flagged = rows.filter((r) => r.warning);
  if (flagged.length > 0) {
    const r = flagged[0];
    takeaway = `${r.code}: your last 3 quizzes fell ${points(r.quizSlide!.drop)} and ${r.upcomingExam!.title} is on ${formatDay(r.upcomingExam!.date)}.`;
  } else if (examsChecked > 0) {
    takeaway = `Your quizzes and homework predicted your exam score within ${EARLY_WARNING_BAND} pts in ${examsPredicted} of ${examsChecked} exam${examsChecked === 1 ? "" : "s"}.`;
  }
  return { rows, examsChecked, examsPredicted, takeaway, sample };
}

// ---------------------------------------------------------------------------
// Journal insights

export interface TagInsight {
  tag: string;
  /** Entries with this tag. */
  entries: number;
  /** Graded work due in the 7 days after them. */
  scores: number;
  /** Average of (score − your normal score in that course); negative = below your normal. */
  delta: number;
}

export interface JournalInsights {
  tags: TagInsight[];
  takeaway: string | null;
  /** Distinct graded scores used across all tags. */
  sample: number;
}

/**
 * For each tag, how the work due in the week after its entries compares with the student's normal in
 * that course (the average of all their scores there). An entry about specific courses only counts
 * work in those courses. A pattern, not proof of cause.
 */
export function journalInsights(
  courses: readonly StatsCourse[],
  entries: readonly JournalEntryView[],
  ctx: ScoredItemContext,
): JournalInsights {
  const perCourse = new Map(courses.map((c) => [c.id, regular(insightItems(c, ctx))]));
  const normal = new Map<string, number>();
  for (const [id, items] of perCourse) {
    if (items.length >= DRIVER_MIN_GROUP) normal.set(id, mean(items.map((i) => i.percent))!);
  }

  const byTag = new Map<string, { entries: number; deltas: Map<string, number> }>();
  const used = new Set<string>();
  for (const entry of entries) {
    // From the day the event starts to a week after it ends (a one-day event ends the day it starts).
    const from = entry.day;
    const to = addDays(entry.endDay ?? entry.day, JOURNAL_WINDOW_DAYS);
    const group = byTag.get(entry.tag) ?? { entries: 0, deltas: new Map<string, number>() };
    group.entries += 1;
    for (const course of courses) {
      if (entry.courseIds.length > 0 && !entry.courseIds.includes(course.id)) continue;
      const base = normal.get(course.id);
      if (base === undefined) continue;
      for (const s of perCourse.get(course.id) ?? []) {
        if (s.day !== null && s.day >= from && s.day <= to) group.deltas.set(s.itemId, s.percent - base);
      }
    }
    byTag.set(entry.tag, group);
  }

  const tags: TagInsight[] = [];
  for (const [tag, g] of byTag) {
    if (g.deltas.size < DRIVER_MIN_GROUP) continue;
    for (const id of g.deltas.keys()) used.add(id);
    tags.push({ tag, entries: g.entries, scores: g.deltas.size, delta: mean([...g.deltas.values()])! });
  }
  tags.sort((a, b) => a.delta - b.delta || a.tag.localeCompare(b.tag));

  let takeaway: string | null = null;
  const biggest = [...tags].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))[0];
  if (biggest) {
    takeaway =
      Math.abs(biggest.delta) < 1
        ? "Work after your journal entries scores about your normal."
        : `Work after “${biggest.tag}” entries scores ${points(biggest.delta)} ${biggest.delta < 0 ? "below" : "above"} your normal.`;
  }
  return { tags, takeaway, sample: used.size };
}
