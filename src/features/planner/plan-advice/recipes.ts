/**
 * Layer 2, recipes: rules that pair a signal with a date on the student's calendar and turn the pair into a
 * candidate recommendation. Each recipe only fires when the student's own numbers back it (enough scores and a
 * big enough effect); with no evidence it says nothing. Pure and tested; ranking is in rank.ts.
 *
 * Payoff is in final-grade points: the percentage-point effect the signal measures, times how much of the
 * course's final grade the work is worth. Flat estimates are used only where the statistics can't measure the
 * effect, and are named in constants.ts.
 */

import { oldStatsHref } from "@/features/insights/old-statistics";
import { addDays, formatDay, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import { itemShareOfFinal } from "@/shared/grades";
import { isExamTitle } from "@/features/planner/plan/load";
import { confidenceFor } from "@/shared/stats/confidence";
import type { StatsCourse, StatsItem } from "@/shared/stats/types";
import type { PlanInputs, Signals } from "./signals";
import { TASK_TITLE_MAX } from "./task-limits";
import type { Candidate, CourseTarget, Evidence, ExamPrepDate, PlanConfidence, RecipeType, TimeFrame } from "./types";
import {
  DRIVER_MIN_GROUP,
  PLAN_EXAM_GAP,
  PLAN_FLAT_PAYOFF,
  PLAN_GPA_TO_POINTS,
  PLAN_LOW_SCORE_DAYS,
  PLAN_LOW_SCORE_DROP,
  PLAN_LOW_SCORE_MIN_SCORES,
  PLAN_MIN_EFFECT,
  PLAN_MONTH_DAYS,
  PLAN_PREP_DAYS,
  PLAN_PREP_EXTRA,
  PLAN_PREP_MAX,
  PLAN_REPEAT_TAG_MIN,
  PLAN_TREND_MIN_WEEKS,
  PLAN_WEEK_DAYS,
  WORKING_MIN_GAP,
} from "@/shared/config";
import { mean } from "@/shared/stats/numbers";
import { insightItems } from "@/shared/stats/scored-items";

const r0 = (n: number) => Math.round(n);
const r1 = (n: number) => Math.round(n * 10) / 10;
const pts = (n: number) => `${r1(n)} pts`;
/** "a B", "an A-": the article that goes with a letter grade. */
const aOr = (letter: string | null, capital = false) => {
  const word = /^[AF]/i.test(letter ?? "") ? "an" : "a";
  return capital ? `${word[0].toUpperCase()}${word.slice(1)}` : word;
};
const later = (a: string, b: string) => (a > b ? a : b);
export const fmtDay = (ymd: string) => formatDay(ymd, { weekday: "short", month: "short", day: "numeric" });
/** A link to a stat box, named by its old Statistics tab and its anchor; oldStatsHref knows where the box is now. */
export const stat = (tab: string, id: string, label: string) => ({ href: oldStatsHref(tab, id), label });
export const ev = (signal: string, label: string, value: number, unit: Evidence["unit"]): Evidence => ({
  signal,
  label,
  value,
  unit,
});
/** A task name the Add-to-tasks form accepts. */
const clip = (title: string) =>
  title.length <= TASK_TITLE_MAX ? title : `${title.slice(0, TASK_TITLE_MAX - 1).trimEnd()}…`;
const gpaLabel = (gain: number) => `+${(Math.round(gain * 100) / 100).toFixed(2)} GPA`;

export interface Upcoming {
  course: StatsCourse;
  item: StatsItem;
  /** The due day, "YYYY-MM-DD". */
  day: string;
  /** Share of the course's final grade (0 to 100). */
  share: number;
}

/** Work still to do: not handed in, not graded, not excused, due today or later. */
export function upcomingWork(i: PlanInputs): Upcoming[] {
  const out: Upcoming[] = [];
  for (const course of i.courses) {
    for (const item of course.items) {
      if (!item.dueAt || item.isExtraCredit || item.status !== "upcoming") continue;
      const day = ymdInTz(item.dueAt, i.timeZone);
      if (day < i.today) continue;
      out.push({ course, item, day, share: itemShareOfFinal(course.input, item.id) });
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || b.share - a.share);
}

export interface Parts {
  type: RecipeType;
  timeFrame: TimeFrame;
  course?: StatsCourse | null;
  targetDate?: string | null;
  /** What the key uses in place of the date: the ideal day before it was moved up to today, or another stable id. */
  keyDate?: string | null;
  itemId?: string | null;
  group?: string | null;
  text: string;
  why: string;
  focus: string;
  payoffPoints: number;
  payoffLabel: string;
  evidence: Evidence[];
  /** Graded scores behind it; 0 for a calendar fact (then confidence is "high" unless `confidence` is given). */
  sample: number;
  confidence?: PlanConfidence;
  source?: Candidate["source"];
  link: Candidate["link"];
  task?: { title: string; minutes: number } | null;
}

export function make(p: Parts): Candidate {
  // Fewer than 5 scores is "hidden" on the Statistics page; here it counts as limited.
  const measured = confidenceFor(p.sample);
  const confidence: PlanConfidence =
    p.confidence ?? (p.sample === 0 ? "high" : measured === "hidden" ? "low" : measured);
  const courseId = p.course?.id ?? null;
  const target = p.targetDate ?? null;
  return {
    key: `${p.type}:${courseId ?? "all"}:${p.keyDate ?? target ?? "-"}`,
    type: p.type,
    timeFrame: p.timeFrame,
    courseId,
    code: p.course?.code ?? null,
    targetDate: target,
    itemId: p.itemId ?? null,
    group: p.group ?? null,
    text: p.text,
    why: p.why,
    focus: p.focus,
    payoff: { points: Math.max(0, p.payoffPoints), label: p.payoffLabel },
    evidence: p.evidence,
    confidence,
    sample: p.sample,
    source: p.source ?? (p.sample === 0 ? "calendar" : "this-semester"),
    link: p.link,
    task:
      p.task && p.course && target
        ? { title: clip(p.task.title), courseId: p.course.id, date: target, minutes: p.task.minutes }
        : null,
    score: { payoff: 0, urgency: 0, confidence: 0, total: 0 },
  };
}

/** The best and worst submission-timing groups, when early work is the better one and the gap is real. */
function earlyBeatsLate(s: Signals, minGap: number) {
  const buckets = s.timing.buckets.filter((b) => b.count >= DRIVER_MIN_GROUP && b.avg !== null);
  if (s.timing.sample === 0 || buckets.length < 2) return null;
  const best = buckets.reduce((a, b) => (b.avg! > a.avg! ? b : a));
  const worst = buckets.reduce((a, b) => (b.avg! < a.avg! ? b : a));
  const gap = best.avg! - worst.avg!;
  if ((best.id !== "few-days" && best.id !== "early") || gap < minGap) return null;
  return { best: best.avg!, worst: worst.avg!, gap };
}

// ---------------------------------------------------------------------------
// This week

export function weekRecipes(i: PlanInputs, s: Signals): Candidate[] {
  const out: Candidate[] = [];
  const upcoming = upcomingWork(i);
  const weekEnd = addDays(i.today, PLAN_WEEK_DAYS - 1);
  const inWeek = upcoming.filter((u) => u.day <= weekEnd);
  const busyWeeks = new Map(s.arc.weeks.filter((w) => w.busy).map((w) => [w.weekStart, w]));

  // Start early: a busy week is coming, and busy weeks have cost this student points.
  const gap = s.crunch.gap;
  if (gap !== null && gap <= -PLAN_MIN_EFFECT) {
    for (const u of upcoming.filter((x) => x.day <= addDays(i.today, 13))) {
      const week = busyWeeks.get(startOfWeek(u.day));
      if (!week) continue;
      const ideal = addDays(u.day, -3);
      const target = later(i.today, ideal);
      out.push(
        make({
          type: "start-early",
          timeFrame: "week",
          course: u.course,
          targetDate: target,
          keyDate: ideal,
          itemId: u.item.id,
          text: `Start ${u.item.title} (${u.course.code}) by ${fmtDay(target)}. It's due in a busy week.`,
          why: `The week it's due has about ${r0(week.hours)} hours of work, and busy weeks have cost you ${pts(-gap)} on average.`,
          focus: `start ${u.item.title} early`,
          payoffPoints: (-gap * u.share) / 100,
          payoffLabel: `Up to ${pts(-gap)} on ${u.item.title}`,
          evidence: [
            ev("busy-weeks", "Busy weeks cost", r1(-gap), "pts"),
            ev("busy-weeks", "Hours due that week", r0(week.hours), "hours"),
          ],
          sample: s.crunch.sample,
          link: stat("habits", "busy-weeks", "Busy weeks vs light weeks"),
          task: { title: `Start ${u.item.title}`, minutes: 60 },
        }),
      );
    }
  }

  // Submit a day early: early work has scored higher for this student.
  const early = earlyBeatsLate(s, Math.max(WORKING_MIN_GAP, PLAN_MIN_EFFECT));
  if (early) {
    for (const u of inWeek
      .slice()
      .sort((a, b) => b.share - a.share)
      .slice(0, 3)) {
      const ideal = addDays(u.day, -1);
      const target = later(i.today, ideal);
      out.push(
        make({
          type: "submit-early",
          timeFrame: "week",
          course: u.course,
          targetDate: target,
          keyDate: ideal,
          itemId: u.item.id,
          text: `Aim to submit ${u.item.title} (${u.course.code}) by ${fmtDay(target)}, a day before it's due.`,
          why: `Work you hand in 1 or more days early has scored ${pts(early.gap)} higher than your latest-submitted work.`,
          focus: `submit ${u.item.title} a day early`,
          payoffPoints: (early.gap * u.share) / 100,
          payoffLabel: `About ${pts(early.gap)} on ${u.item.title}`,
          evidence: [
            ev("early-submission", "Early beats late by", r1(early.gap), "pts"),
            ev("early-submission", "Best average", r0(early.best), "%"),
          ],
          sample: s.timing.sample,
          link: stat("habits", "early-submission", "Scores by how early you submit"),
          task: { title: `Submit ${u.item.title}`, minutes: 30 },
        }),
      );
    }
  }

  // One class affects another: finish the other class's work before the loaded class's exam week.
  for (const pair of s.spillover.pairs) {
    if (pair.gap > -PLAN_MIN_EFFECT) continue;
    const from = i.courses.find((c) => c.id === pair.from.courseId);
    const to = i.courses.find((c) => c.id === pair.to.courseId);
    if (!from || !to) continue;
    const trigger = upcoming.find(
      (u) => u.course.id === from.id && isExamTitle(u.item.title) && u.day <= addDays(i.today, 13),
    );
    if (!trigger) continue;
    const weekStart = startOfWeek(trigger.day);
    const near = upcoming.filter((u) => u.course.id === to.id && u.day >= weekStart && u.day <= addDays(weekStart, 6));
    if (near.length === 0) continue;
    const ideal = addDays(weekStart, -1);
    const target = later(i.today, ideal);
    const top = near.slice().sort((a, b) => b.share - a.share)[0];
    out.push(
      make({
        type: "class-spillover",
        timeFrame: "week",
        course: to,
        targetDate: target,
        keyDate: ideal,
        itemId: top.item.id,
        text: `Finish ${top.item.title} (${to.code}) by ${fmtDay(target)}, before ${from.code}'s busy week.`,
        why: `Your ${to.code} scores run ${pts(-pair.gap)} lower in weeks when ${from.code} is loaded, and ${trigger.item.title} is due ${fmtDay(trigger.day)}.`,
        focus: `finish ${to.code} work before ${from.code}'s busy week`,
        payoffPoints: (-pair.gap * top.share) / 100,
        payoffLabel: `Up to ${pts(-pair.gap)} in ${to.code}`,
        evidence: [ev("class-spillover", `${to.code} drops in ${from.code}'s busy weeks`, r1(-pair.gap), "pts")],
        sample: s.spillover.sample,
        link: stat("habits", "class-spillover", "How one course affects another"),
        task: { title: `Finish ${top.item.title}`, minutes: 60 },
      }),
    );
  }

  // An event on the check-in: finish the work due around it first.
  for (const entry of i.journal) {
    const end = entry.endDay ?? entry.day;
    if (entry.day < i.today || entry.day > addDays(i.today, PLAN_MONTH_DAYS - 1)) continue;
    const around = upcoming
      .filter(
        (u) =>
          (entry.courseIds.length === 0 || entry.courseIds.includes(u.course.id)) &&
          u.day >= entry.day &&
          u.day <= addDays(end, 7),
      )
      .sort((a, b) => b.share - a.share);
    if (around.length === 0) continue;
    const insight = s.journal.tags.find((t) => t.tag === entry.tag && t.delta <= -PLAN_MIN_EFFECT);
    const ideal = addDays(entry.day, -1);
    const target = later(i.today, ideal);
    const top = around[0];
    const drop = insight ? -insight.delta : PLAN_FLAT_PAYOFF.noHistory;
    out.push(
      make({
        type: "event-ahead",
        timeFrame: "week",
        course: top.course,
        targetDate: target,
        keyDate: ideal,
        itemId: top.item.id,
        text: `Finish ${top.item.title} (${top.course.code}) before ${entry.tag.toLowerCase()} starts on ${fmtDay(entry.day)}.`,
        why: insight
          ? `After "${entry.tag}" entries your scores have run ${pts(-insight.delta)} below your normal.`
          : `You have "${entry.tag}" on ${fmtDay(entry.day)} and ${around.length} ${around.length === 1 ? "item is" : "items are"} due around it.`,
        focus: `finish ${top.item.title} before ${entry.tag.toLowerCase()}`,
        payoffPoints: (drop * top.share) / 100,
        payoffLabel: insight ? `Up to ${pts(drop)} on ${top.item.title}` : "Less last-minute pressure",
        evidence: insight
          ? [ev("life-events", `After "${entry.tag}" scores run`, r1(insight.delta), "pts")]
          : [ev("check-in", "Items due around the event", around.length, "count")],
        sample: insight ? insight.scores : 0,
        confidence: insight ? undefined : "low",
        source: insight ? "this-semester" : "calendar",
        link: stat("habits", "life-events", "How journal entries affect your scores"),
        task: { title: `Finish ${top.item.title}`, minutes: 60 },
      }),
    );
  }

  // A recent low score: what to do on the next assignment in that course.
  for (const course of i.courses) {
    const scored = insightItems(course, { timeZone: i.timeZone, semesterStart: i.semesterStart }).filter(
      (x) => !x.isExtraCredit,
    );
    if (scored.length < PLAN_LOW_SCORE_MIN_SCORES) continue;
    const avg = mean(scored.map((x) => x.percent))!;
    const cutoff = addDays(i.today, -PLAN_LOW_SCORE_DAYS);
    const low = scored
      .filter((x) => x.day !== null && x.day >= cutoff && x.percent <= avg - PLAN_LOW_SCORE_DROP)
      .sort((a, b) => b.day!.localeCompare(a.day!))[0];
    const next = upcoming.find((u) => u.course.id === course.id);
    if (!low || !next) continue;
    const behind = avg - low.percent;
    out.push(
      make({
        type: "after-low-score",
        timeFrame: "week",
        course,
        targetDate: i.today,
        keyDate: low.day,
        itemId: next.item.id,
        text: `${low.title} came in at ${r0(low.percent)}%. Before ${next.item.title}, check what cost you points on it.`,
        why: `That's ${r0(behind)} pts under your ${r0(avg)}% ${course.code} average.`,
        focus: `review what went wrong on ${low.title}`,
        payoffPoints: (behind * next.share) / 100,
        payoffLabel: `Up to ${pts(behind)} on ${next.item.title}`,
        evidence: [
          ev("low-score", "Low score", r0(low.percent), "%"),
          ev("low-score", "Course average", r0(avg), "%"),
          ev("low-score", "Points under average", r0(behind), "pts"),
        ],
        sample: scored.length,
        link: stat("costs", "costliest-assignments", "Assignments that cost you the most"),
        task: { title: `Review feedback on ${low.title}`, minutes: 30 },
      }),
    );
  }

  // Dropped scores: a low-stakes place to save time.
  for (const net of s.safety.nets) {
    const next = net.next
      ? inWeek.find((u) => u.course.id === net.courseId && u.item.title === net.next!.title)
      : undefined;
    if (!next) continue;
    out.push(
      make({
        type: "dropped-score",
        timeFrame: "week",
        course: next.course,
        targetDate: next.day,
        itemId: next.item.id,
        text: `${next.item.title} (${next.course.code}) is a good place to save time: your lowest ${net.categoryName} score is dropped.`,
        why: `A score below ${r0(net.floor)}% on it counts the same as ${r0(net.floor)}%.`,
        focus: `keep ${next.item.title} quick`,
        payoffPoints: PLAN_FLAT_PAYOFF.dropped,
        payoffLabel: "Time back for other courses",
        evidence: [ev("dropped-scores", "Score floor", r0(net.floor), "%")],
        sample: s.safety.sample,
        link: stat("targets", "dropped-scores", "Dropped scores"),
        task: null,
      }),
    );
  }

  // A possible grading error or ungraded work: follow up.
  for (const f of s.audit.findings) {
    if (f.severity === "low") continue;
    const course = i.courses.find((c) => c.id === f.courseId);
    if (!course) continue;
    out.push(
      make({
        type: "follow-up",
        timeFrame: "week",
        course,
        targetDate: i.today,
        keyDate: f.id,
        text: `Ask your ${course.code} professor about this: ${f.title}.`,
        why:
          f.severity === "high"
            ? "It looks like a clear mistake or a long wait for a grade."
            : "It's worth a quick check.",
        focus: `follow up on ${f.check === "ungraded" ? "work waiting for a score" : "a possible grading error"} in ${course.code}`,
        payoffPoints: f.severity === "high" ? PLAN_FLAT_PAYOFF.auditHigh : PLAN_FLAT_PAYOFF.auditMedium,
        payoffLabel: "A possible grade correction",
        evidence: [ev("grading-errors", "Open flags", s.audit.findings.length, "count")],
        sample: 0,
        confidence: f.severity === "high" ? "high" : "medium",
        source: "this-semester",
        link: stat("errors", "grading-errors", "Gradebook audit"),
        task: { title: `Email ${course.code} professor: ${f.title}`, minutes: 15 },
      }),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// This month

const quizDrop = (s: Signals, courseId: string) =>
  s.early.rows.find((r) => r.courseId === courseId)?.quizSlide?.drop ?? null;

/** Exam dates in the next six weeks with when to start preparing; closer to the exam = shorter lead. */
export function examPrepDates(i: PlanInputs, s: Signals): ExamPrepDate[] {
  const out: ExamPrepDate[] = [];
  const horizon = addDays(i.today, 42);
  const entries: { course: StatsCourse; title: string; date: string }[] = [];
  for (const k of i.examKeyDates) {
    const course = i.courses.find((c) => c.id === k.courseId);
    if (course && k.date >= i.today && k.date <= horizon) entries.push({ course, title: k.title, date: k.date });
  }
  for (const u of upcomingWork(i)) {
    if (isExamTitle(u.item.title) && u.day <= horizon)
      entries.push({ course: u.course, title: u.item.title, date: u.day });
  }
  const seen = new Set<string>();
  for (const e of entries.sort((a, b) => a.date.localeCompare(b.date))) {
    const id = `${e.course.id}:${e.date}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const reasons: string[] = [];
    let lead = PLAN_PREP_DAYS;
    const drop = quizDrop(s, e.course.id);
    if (drop !== null) {
      lead += PLAN_PREP_EXTRA;
      reasons.push(`your last 3 quizzes fell ${r0(drop)} pts`);
    }
    const eh = s.examsHomework.rows.find((r) => r.courseId === e.course.id);
    if (eh && eh.gap <= -PLAN_EXAM_GAP) {
      lead += PLAN_PREP_EXTRA;
      reasons.push(`your exams run ${r0(-eh.gap)} pts below your homework`);
    }
    lead = Math.min(lead, PLAN_PREP_MAX);
    out.push({
      courseId: e.course.id,
      code: e.course.code,
      color: e.course.color,
      exam: e.title,
      examDate: e.date,
      prepStart: later(i.today, addDays(e.date, -lead)),
      leadDays: lead,
      reasons,
    });
  }
  return out;
}

export function monthRecipes(i: PlanInputs, s: Signals): Candidate[] {
  const out: Candidate[] = [];
  const monthEnd = addDays(i.today, PLAN_MONTH_DAYS - 1);
  const thisMonday = startOfWeek(i.today);
  const upcoming = upcomingWork(i);

  // Front-load: a busy week in the next four weeks.
  const gap = s.crunch.gap;
  const gapReal = gap !== null && gap <= -PLAN_MIN_EFFECT;
  for (const w of s.arc.weeks) {
    if (!w.busy || w.weekStart <= thisMonday || w.weekStart > monthEnd) continue;
    const due = upcoming.filter((u) => startOfWeek(u.day) === w.weekStart);
    const share = due.reduce((a, u) => a + u.share, 0);
    const effect = gapReal ? -gap : PLAN_FLAT_PAYOFF.noHistory;
    const ideal = addDays(w.weekStart, -7);
    const target = later(i.today, ideal);
    const biggest = due.slice().sort((a, b) => b.share - a.share)[0];
    out.push(
      make({
        type: "front-load",
        timeFrame: "month",
        course: biggest?.course ?? null,
        targetDate: target,
        keyDate: ideal,
        text: `The week of ${fmtDay(w.weekStart)} is busy. Start ${biggest ? `${biggest.item.title} (${biggest.course.code})` : "its biggest work"} the week before.`,
        why: `It has about ${r0(w.hours)} hours of work${w.exams > 0 ? ` and ${w.exams} ${w.exams === 1 ? "exam" : "exams"}` : ""}${gapReal ? `, and busy weeks have cost you ${pts(-gap)}` : ""}.`,
        focus: `start work for the week of ${fmtDay(w.weekStart)} early`,
        payoffPoints: (effect * share) / 100,
        payoffLabel: gapReal ? `Up to ${pts(-gap)} on that week's work` : "A calmer busy week",
        evidence: [
          ev("busy-weeks", "Hours due that week", r0(w.hours), "hours"),
          ...(w.exams > 0 ? [ev("busy-weeks", "Exams that week", w.exams, "exams")] : []),
          ...(gapReal ? [ev("busy-weeks", "Busy weeks cost", r1(-gap), "pts")] : []),
        ],
        sample: gapReal ? s.crunch.sample : 0,
        confidence: gapReal ? undefined : "low",
        link: stat("habits", "busy-weeks", "Busy weeks vs light weeks"),
        task: biggest ? { title: `Start ${biggest.item.title}`, minutes: 60 } : null,
      }),
    );
  }

  // Exam prep start dates: the closest exams become recommendations.
  for (const p of examPrepDates(i, s)
    .filter((x) => x.examDate <= monthEnd)
    .slice(0, 3)) {
    const course = i.courses.find((c) => c.id === p.courseId)!;
    const exam = course.items.find((x) => x.title === p.exam && x.dueAt && ymdInTz(x.dueAt, i.timeZone) === p.examDate);
    const share = exam ? itemShareOfFinal(course.input, exam.id) : 0;
    const eh = s.examsHomework.rows.find((r) => r.courseId === course.id);
    const ehReal = !!eh && eh.gap <= -PLAN_MIN_EFFECT;
    const drop = quizDrop(s, course.id);
    out.push(
      make({
        type: "exam-prep",
        timeFrame: "month",
        course,
        targetDate: p.prepStart,
        keyDate: addDays(p.examDate, -p.leadDays),
        itemId: exam?.id ?? null,
        text: `Start preparing for ${p.exam} (${course.code}) on ${fmtDay(p.prepStart)}, ${p.leadDays} days before it.`,
        why:
          p.reasons.length > 0
            ? `That's earlier than usual because ${p.reasons.join(" and ")}.`
            : `The exam is ${fmtDay(p.examDate)}.`,
        focus: `start preparing for ${p.exam}`,
        payoffPoints: ((ehReal ? -eh!.gap : PLAN_FLAT_PAYOFF.noHistory) * share) / 100,
        payoffLabel: ehReal ? `Up to ${pts(-eh!.gap)} on the exam` : "A calmer lead-up",
        evidence: [
          ev("exam-prep", "Days to prepare", p.leadDays, "days"),
          ...(eh && eh.gap <= -PLAN_EXAM_GAP
            ? [ev("exams-vs-homework", "Exams run below homework by", r0(-eh.gap), "pts")]
            : []),
          ...(drop !== null ? [ev("quiz-vs-exam", "Quiz drop", r0(drop), "pts")] : []),
        ],
        sample: p.reasons.length > 0 ? s.examsHomework.sample : 0,
        link: stat("costs", "exams-vs-homework", "Exams vs homework"),
        task: { title: `Start preparing for ${p.exam}`, minutes: 90 },
      }),
    );
  }

  // Focus class of the month: the best "within reach" row.
  const within = s.focus.rows
    .filter((r) => r.realism === "within" && r.nextLetter && r.needed !== null && r.gapToNext !== null)
    .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0))[0];
  if (within) {
    const gain = within.gain ?? 0;
    out.push(
      make({
        type: "focus-class",
        timeFrame: "month",
        course: i.courses.find((c) => c.id === within.courseId) ?? null,
        targetDate: thisMonday,
        text: `Make ${within.code} your focus course this month: ${aOr(within.nextLetter)} ${within.nextLetter} is within reach.`,
        why: `You're ${r1(within.gapToNext!)} pts from ${aOr(within.nextLetter)} ${within.nextLetter} and need ${r0(within.needed!)}% on what's left${within.recent !== null ? `; you've been averaging ${r0(within.recent)}%` : ""}.`,
        focus: `put extra time into ${within.code}`,
        payoffPoints: gain * PLAN_GPA_TO_POINTS,
        payoffLabel:
          gain > 0 ? gpaLabel(gain) : `${aOr(within.nextLetter, true)} ${within.nextLetter} in ${within.code}`,
        evidence: [
          ev("next-letter", "Points to the next letter", r1(within.gapToNext!), "pts"),
          ev("next-letter", "Average needed", r0(within.needed!), "%"),
          ...(within.recent !== null ? [ev("next-letter", "Recent average", r0(within.recent), "%")] : []),
        ],
        sample: within.scores,
        link: stat("targets", "next-letter", "Points needed for the next letter"),
        task: null,
      }),
    );
  }

  // A recurring life event: the same tag keeps coming up and another is ahead.
  const counts = new Map<string, number>();
  for (const e of i.journal) counts.set(e.tag, (counts.get(e.tag) ?? 0) + 1);
  for (const [tag, n] of counts) {
    const next = i.journal
      .filter((e) => e.tag === tag && e.day >= i.today && e.day <= monthEnd)
      .sort((a, b) => a.day.localeCompare(b.day))[0];
    if (n < PLAN_REPEAT_TAG_MIN || !next) continue;
    out.push(
      make({
        type: "recurring-event",
        timeFrame: "month",
        targetDate: later(i.today, addDays(next.day, -3)),
        keyDate: addDays(next.day, -3),
        text: `"${tag}" keeps coming up (${n} times). Build in buffer time before ${fmtDay(next.day)}.`,
        why: `It has come up ${n} times this semester, with another on ${fmtDay(next.day)}.`,
        focus: `plan buffer time around ${tag.toLowerCase()}`,
        payoffPoints: 1,
        payoffLabel: "Fewer last-minute scrambles",
        evidence: [ev("journal", `"${tag}" entries`, n, "count")],
        sample: 0,
        confidence: "medium",
        source: "this-semester",
        link: stat("habits", "life-events", "How journal entries affect your scores"),
        task: null,
      }),
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// This semester

/** One stance per class: push, protect or accept. */
export function classTargets(i: PlanInputs, s: Signals): CourseTarget[] {
  return i.courses.map((c) => {
    const row = s.focus.rows.find((r) => r.courseId === c.id);
    const base = { courseId: c.id, code: c.code, color: c.color };
    if (!row || row.realism === null)
      return {
        ...base,
        stance: "none" as const,
        reason: "Nothing to decide yet: no work is left to change the grade.",
      };
    const recent = row.recent !== null ? `${r0(row.recent)}%` : "less";
    if (row.realism === "within" || row.realism === "stretch")
      return {
        ...base,
        stance: "push" as const,
        reason: `${aOr(row.nextLetter, true)} ${row.nextLetter} needs ${r0(row.needed ?? 0)}% on what's left; you've averaged ${recent} lately.`,
      };
    if (row.realism === "safe")
      return {
        ...base,
        stance: "protect" as const,
        reason:
          row.keepNeeded !== null
            ? `Keeping your ${row.letter} needs ${r0(row.keepNeeded)}% on what's left.`
            : `You're at the top letter, ${row.letter}.`,
      };
    return {
      ...base,
      stance: "accept" as const,
      reason: `${aOr(row.nextLetter, true)} ${row.nextLetter} needs ${r0(row.needed ?? 0)}% when you've averaged ${recent}; holding your ${row.letter} is the goal.`,
    };
  });
}

export function semesterRecipes(i: PlanInputs, s: Signals): Candidate[] {
  const out: Candidate[] = [];
  const key = i.semesterStart ?? i.today;
  const upcoming = upcomingWork(i);
  const courseOf = (id: string) => i.courses.find((c) => c.id === id) ?? null;

  const push = s.focus.rows
    .filter(
      (r) =>
        (r.realism === "within" || r.realism === "stretch") &&
        r.nextLetter &&
        r.needed !== null &&
        r.gapToNext !== null,
    )
    .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0))[0];
  if (push) {
    out.push(
      make({
        type: "push",
        timeFrame: "semester",
        course: courseOf(push.courseId),
        targetDate: key,
        text: `Push in ${push.code}: ${aOr(push.nextLetter)} ${push.nextLetter} is ${push.realism === "within" ? "within reach" : "a stretch, but possible"}.`,
        why: `It needs ${r0(push.needed!)}% on what's left, and you've been averaging ${push.recent !== null ? `${r0(push.recent)}%` : "less"} on that kind of work.`,
        focus: `push in ${push.code}`,
        payoffPoints: (push.gain ?? 0) * PLAN_GPA_TO_POINTS,
        payoffLabel: push.gain
          ? gpaLabel(push.gain)
          : `${aOr(push.nextLetter, true)} ${push.nextLetter} in ${push.code}`,
        evidence: [
          ev("next-letter", "Average needed", r0(push.needed!), "%"),
          ev("next-letter", "Points to the next letter", r1(push.gapToNext!), "pts"),
          ...(push.recent !== null ? [ev("next-letter", "Recent average", r0(push.recent), "%")] : []),
        ],
        sample: push.scores,
        link: stat("targets", "next-letter", "Points needed for the next letter"),
        task: null,
      }),
    );
  }

  const safe = s.focus.rows.find(
    (r) => r.realism === "safe" && r.keepNeeded !== null && (r.recent === null || r.keepNeeded <= r.recent - 3),
  );
  if (safe) {
    out.push(
      make({
        type: "protect",
        timeFrame: "semester",
        course: courseOf(safe.courseId),
        targetDate: key,
        text: `You can ease off in ${safe.code}. Your ${safe.letter} is safe if you keep your usual pace.`,
        why: `Holding the ${safe.letter} needs ${r0(safe.keepNeeded!)}% on what's left${safe.recent !== null ? `, and you've been averaging ${r0(safe.recent)}%` : ""}.`,
        focus: `ease off in ${safe.code}`,
        payoffPoints: 1,
        payoffLabel: "Time back for courses that need it",
        evidence: [
          ev("next-letter", "Average needed to keep it", r0(safe.keepNeeded!), "%"),
          ...(safe.recent !== null ? [ev("next-letter", "Recent average", r0(safe.recent), "%")] : []),
        ],
        sample: safe.scores,
        link: stat("targets", "next-letter", "Points needed for the next letter"),
        task: null,
      }),
    );
  }

  const unlikely = s.focus.rows.find((r) => r.realism === "unlikely" && r.needed !== null && r.nextLetter);
  if (unlikely) {
    out.push(
      make({
        type: "accept",
        timeFrame: "semester",
        course: courseOf(unlikely.courseId),
        targetDate: key,
        text: `${aOr(unlikely.nextLetter, true)} ${unlikely.nextLetter} in ${unlikely.code} is unlikely. Aim to hold your ${unlikely.letter} and spend the extra time elsewhere.`,
        why: `It needs ${r0(unlikely.needed!)}% on what's left${unlikely.recent !== null ? `, and you've been averaging ${r0(unlikely.recent)}%` : ""}.`,
        focus: `hold your ${unlikely.letter} in ${unlikely.code}`,
        payoffPoints: 1,
        payoffLabel: "Effort where it counts",
        evidence: [
          ev("next-letter", "Average needed", r0(unlikely.needed!), "%"),
          ...(unlikely.recent !== null ? [ev("next-letter", "Recent average", r0(unlikely.recent), "%")] : []),
        ],
        sample: unlikely.scores,
        link: stat("targets", "next-letter", "Points needed for the next letter"),
        task: null,
      }),
    );
  }

  // One habit to change: the biggest pattern. The ranking keeps only one "habit".
  const examShare = upcoming.filter((u) => isExamTitle(u.item.title)).reduce((a, u) => a + u.share, 0);
  const allShare = upcoming.reduce((a, u) => a + u.share, 0);
  const o = s.examsHomework.overall;
  if (o && o.gap <= -PLAN_EXAM_GAP && s.examsHomework.sample > 0) {
    out.push(
      make({
        type: "habit",
        timeFrame: "semester",
        group: "habit",
        targetDate: key,
        text: `Change one habit: start exam review a week earlier. Your exams run ${pts(-o.gap)} below your homework.`,
        why: `Exams average ${r0(o.exam.avg)}% and homework ${r0(o.homework.avg)}%.`,
        focus: "start exam review a week earlier",
        payoffPoints: (-o.gap * examShare) / 100,
        payoffLabel: `Up to ${pts(-o.gap)} on the exams left`,
        evidence: [
          ev("exams-vs-homework", "Exams below homework by", r1(-o.gap), "pts"),
          ev("exams-vs-homework", "Exam average", r0(o.exam.avg), "%"),
        ],
        sample: s.examsHomework.sample,
        link: stat("costs", "exams-vs-homework", "Exams vs homework"),
        task: null,
      }),
    );
  }
  const early = earlyBeatsLate(s, PLAN_MIN_EFFECT);
  if (early) {
    out.push(
      make({
        type: "habit",
        timeFrame: "semester",
        group: "habit",
        targetDate: key,
        text: `Change one habit: hand work in a day or more early. It has scored ${pts(early.gap)} higher for you.`,
        why: `Your best group averages ${r0(early.best)}% and your lowest ${r0(early.worst)}%.`,
        focus: "hand work in a day early",
        payoffPoints: (early.gap * allShare) / 100,
        payoffLabel: `About ${pts(early.gap)} on work still to come`,
        evidence: [
          ev("early-submission", "Early beats late by", r1(early.gap), "pts"),
          ev("early-submission", "Best average", r0(early.best), "%"),
          ev("early-submission", "Lowest average", r0(early.worst), "%"),
        ],
        sample: s.timing.sample,
        link: stat("habits", "early-submission", "Scores by how early you submit"),
        task: null,
      }),
    );
  }
  const scoredWeeks = s.arc.weeks.filter((w) => w.avg !== null && w.scores > 0);
  if (scoredWeeks.length >= PLAN_TREND_MIN_WEEKS) {
    const third = Math.floor(scoredWeeks.length / 3);
    const first = mean(scoredWeeks.slice(0, third).map((w) => w.avg!))!;
    const last = mean(scoredWeeks.slice(-third).map((w) => w.avg!))!;
    const fade = first - last;
    if (fade >= PLAN_EXAM_GAP) {
      out.push(
        make({
          type: "habit",
          timeFrame: "semester",
          group: "habit",
          targetDate: key,
          text: `Change one habit: plan the late semester now. Your weekly average has slid ${pts(fade)} since the start.`,
          why: `Early weeks averaged ${r0(first)}% and the latest ${r0(last)}%.`,
          focus: "plan ahead for the late semester",
          payoffPoints: (fade * allShare) / 100,
          payoffLabel: `Up to ${pts(fade)} on work still to come`,
          evidence: [
            ev("weekly-average", "Slide since the start", r1(fade), "pts"),
            ev("weekly-average", "Early average", r0(first), "%"),
            ev("weekly-average", "Latest average", r0(last), "%"),
          ],
          sample: scoredWeeks.reduce((a, w) => a + w.scores, 0),
          link: stat("trends", "grade-over-time", "Grade by course over time"),
          task: null,
        }),
      );
    }
  }
  return out;
}
