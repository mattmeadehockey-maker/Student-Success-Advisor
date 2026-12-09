/**
 * Every threshold the app's analysis uses, in one place. Change a number here and every page, statistic, plan step
 * and empty-state message that depends on it follows. Pure values only (no imports at run time), so server code,
 * client components, scripts and tests can all read it. `config.test.ts` pins each default, so a change here is
 * always deliberate.
 *
 * Units are in the names or the comments: "points" are percentage points of a score or grade, "share" is percent of
 * a course's final grade, days and hours are calendar time.
 *
 * Not here on purpose: input and storage limits (name lengths, upload sizes, how many journal entries), security
 * settings (sign-in throttling, password cost, session length), limits on what is sent to Gemini, rounding
 * tolerances, and chart padding. They are rules about safety and layout, not about what a score means.
 */

import type { GradeScaleEntry } from "@/shared/grades/types";

// ---------------------------------------------------------------------------
// Letter cutoffs and GPA points

/** Used when a syllabus doesn't give its own scale: the lowest percent that earns each letter. */
export const DEFAULT_GRADE_SCALE: readonly GradeScaleEntry[] = [
  { letter: "A", minPercent: 93 },
  { letter: "A-", minPercent: 90 },
  { letter: "B+", minPercent: 87 },
  { letter: "B", minPercent: 83 },
  { letter: "B-", minPercent: 80 },
  { letter: "C+", minPercent: 77 },
  { letter: "C", minPercent: 73 },
  { letter: "C-", minPercent: 70 },
  { letter: "D+", minPercent: 67 },
  { letter: "D", minPercent: 63 },
  { letter: "D-", minPercent: 60 },
  { letter: "F", minPercent: 0 },
];

/** The common 4.0 plus/minus scale: GPA points per letter. A starting point; Settings → Grade scale changes it. */
export const DEFAULT_GRADE_POINTS: Readonly<Record<string, number>> = {
  A: 4,
  "A-": 3.67,
  "B+": 3.33,
  B: 3,
  "B-": 2.67,
  "C+": 2.33,
  C: 2,
  "C-": 1.67,
  "D+": 1.33,
  D: 1,
  "D-": 0.67,
  F: 0,
};

/** Passing line for a Pass / Fail course when neither the student nor the scale says otherwise. */
export const FALLBACK_PASSING_PERCENT = 60;

// ---------------------------------------------------------------------------
// How much data a statistic needs

/**
 * How many graded scores a statistic needs before it is shown, and how sure it sounds: under `low` the statistic is
 * hidden ("Not enough data yet"), then Low, Medium, High confidence.
 */
export const CONFIDENCE_THRESHOLDS = { low: 5, medium: 15, high: 30 } as const;
/** A comparison (busy vs light weeks, before vs after, one timing group) needs at least this many scores per side. */
export const DRIVER_MIN_GROUP = 3;
/** Exams vs homework, per course: how many of each a course needs before its gap is shown. */
export const EXAM_HOMEWORK_MIN_EXAMS = 1;
export const EXAM_HOMEWORK_MIN_HOMEWORK = 2;
/** Exams vs homework, all courses together: at least this many exams (and DRIVER_MIN_GROUP homework scores). */
export const EXAM_HOMEWORK_OVERALL_MIN_EXAMS = 2;
/** Exam warning: how many quiz or homework scores must come before an exam for it to be compared. */
export const EARLY_WARNING_MIN_BEFORE = 2;
/** Best and weakest semester on the career summary only count semesters with at least this many GPA credits. */
export const BEST_SEMESTER_MIN_CREDITS = 3;

// ---------------------------------------------------------------------------
// What a score means

/** A score this many points below the same course's other scores is probably a placeholder or a mistake. */
export const SUSPECT_DROP = 40;
/** Participation and attendance are graded on a different footing (often a placeholder zero), so a smaller drop counts. */
export const SUSPECT_DROP_PARTICIPATION = 25;
/** Fewer other scores than this and there is no "usual" to compare a suspect score against. */
export const SUSPECT_MIN_OTHERS = 3;

// ---------------------------------------------------------------------------
// Momentum, consistency and direction

/** Momentum: the average of this many most recent scores is compared with the course's average. */
export const MOMENTUM_WINDOW = 3;
/** Points the recent average must differ by to count as Rising or Slipping. */
export const MOMENTUM_MARGIN = 3;
/** Consistency: a course's scores spread wider than this (standard deviation, in points) are "Up-and-down". */
export const CONSISTENCY_CUTOFF = 8;
/** Weekly averages whose best and worst week are closer than this many points "have barely moved". */
export const WEEKLY_FLAT_WITHIN = 2;

// ---------------------------------------------------------------------------
// When a difference is real (points)

/** How one course affects another: a gap smaller than this is described as no clear effect. */
export const SPILLOVER_CLEAR_GAP = 2;
/** Submission timing: a gap smaller than this is described as making little difference. */
export const CLASS_CLEAR_GAP = 2;
/** Exam warning: quiz and homework work before an exam "predicted" it when the two are this close. */
export const EARLY_WARNING_BAND = 4;
/** Exam warning: how many of the latest quizzes are checked for a slide... */
export const EARLY_WARNING_RECENT_QUIZZES = 3;
/** ...and how many points they have to fall, first to last, to raise a flag. */
export const EARLY_WARNING_DROP = 3;

// ---------------------------------------------------------------------------
// Targets: how realistic the next letter is, and how safe the current one is

/** A course is "watch" (not yet "at risk") while the required average is at most this many points above its grade. */
export const WATCH_MARGIN = 3;
/** Points above the current average that count as a modest step up rather than a stretch (course narrative). */
export const MODEST_GAP = 3;
/** A score aim for one assignment is a stretch when it is more than this many points above your pace on it. */
export const SCORE_AIM_STRETCH_MARGIN = 3;
/** "All of your grades are in" from this share of the course graded (rounding: 99.5 shows as 100). */
export const ALL_GRADED_PERCENT = 99.5;
/** From this share graded, "little is left to change". */
export const MOSTLY_GRADED_PERCENT = 85;

// ---------------------------------------------------------------------------
// Gradebook audit

/** Handed-in work still waiting for a score after this many days is flagged; the later two raise severity. */
export const WAITING_FOR_SCORE_DAYS = 14;
export const UNGRADED_MEDIUM_DAYS = 21;
export const UNGRADED_HIGH_DAYS = 28;
/** A weight difference (syllabus vs Canvas) this many points or more is Medium; the second number makes it High. */
export const WEIGHT_MEDIUM = 3;
export const WEIGHT_HIGH = 10;
/** Weights closer than this are the same (Canvas stores them rounded). */
export const WEIGHT_TOLERANCE = 0.5;
/** A late penalty taking this share of the assignment's points or more is Medium; the second number makes it High. */
export const LATE_PENALTY_MEDIUM_SHARE = 3;
export const LATE_PENALTY_HIGH_SHARE = 10;
/** A score this many standard deviations below your average in the course is flagged; the later two raise severity. */
export const OUTLIER_SD = 2;
export const OUTLIER_MEDIUM_SD = 2.5;
export const OUTLIER_HIGH_SD = 3;
/** ...and it must also sit at least this many points below the average, so a tiny spread can't flag a 98 among 100s. */
export const OUTLIER_MIN_DROP = 10;
/** A course needs this many scores before its spread means anything. */
export const OUTLIER_MIN_SCORES = 5;

// ---------------------------------------------------------------------------
// Submission timing (from Canvas submission times), in hours before the due date: the edges of the groups

export const TIMING_LAST_MINUTE_HOURS = 2;
export const TIMING_SAME_DAY_HOURS = 24;
export const TIMING_FEW_DAYS_HOURS = 72;

// ---------------------------------------------------------------------------
// Journal and busy weeks

/** Work due within this many days after a journal entry counts as "after" it. */
export const JOURNAL_WINDOW_DAYS = 7;
/** A week is busy when the estimated hours of everything due in it reach this (a typical 4-course week runs ~9–13)... */
export const BUSY_WEEK_HOURS = 18;
/** ...or it holds this many exams or more. */
export const BUSY_WEEK_EXAMS = 2;

// ---------------------------------------------------------------------------
// Study hours

/** An assignment without an hour estimate counts as a bigger piece of work when it is worth at least this share of the
 * final grade. */
export const BIG_ITEM_SHARE = 10;

// ---------------------------------------------------------------------------
// Freshness

/** How old Canvas grades can get before the app says they may be out of date. */
export const GRADES_STALE_MS = 24 * 60 * 60 * 1000;
/** Canvas auto-sync runs when the last good sync is older than this... */
export const CANVAS_AUTO_SYNC_AFTER_MS = 6 * 60 * 60 * 1000;
/** ...but not more often than this, so a failing Canvas isn't hit on every page view. */
export const CANVAS_RETRY_MS = 15 * 60 * 1000;

// ---------------------------------------------------------------------------
// Notifications

/** A semester is taken to have ended this many weeks after its courses start, unless an assignment is due later. */
export const SEMESTER_WEEKS = 16;
/** An exam or big assignment that is not handed in yet is flagged this many days before it is due. */
export const DEADLINE_ALERT_DAYS = 3;
/** An exam is flagged this many days ahead, with the score it needs. */
export const EXAM_HEADSUP_DAYS = 7;
/** Canvas is flagged as out of date after this many days without a good sync. */
export const CANVAS_STALE_DAYS = 3;
