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
 * settings (sign-in throttling, password cost, session length), limits on what is sent to Claude, rounding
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

/** Babson College undergraduate quality points per letter (catalog: "Grading System"). */
export const BABSON_POINTS: Readonly<Record<string, number>> = {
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
/** Improving or slipping: a course needs at least this many scores before its two halves mean anything. */
export const DIRECTION_MIN_SCORES = 4;
/** A course needs this many graded scores before its grade counts as a starting point (the first few swing wildly). */
export const IMPACT_START_SCORES = 3;
/** Exams vs homework, per course: how many of each a course needs before its gap is shown. */
export const EXAM_HOMEWORK_MIN_EXAMS = 1;
export const EXAM_HOMEWORK_MIN_HOMEWORK = 2;
/** Exams vs homework, all courses together: at least this many exams (and DRIVER_MIN_GROUP homework scores). */
export const EXAM_HOMEWORK_OVERALL_MIN_EXAMS = 2;
/** Exam warning: how many quiz or homework scores must come before an exam for it to be compared. */
export const EARLY_WARNING_MIN_BEFORE = 2;
/** Records, most improved course: a course needs this many scores in each half (first half vs second half). */
export const RECORDS_MIN_PER_HALF = 3;
/** Records, most improved course: the second half must beat the first by at least this many points to count. */
export const RECORDS_MIN_IMPROVEMENT = 1;
/** A run of strong scores shorter than this isn't called a streak. */
export const STREAK_MIN = 2;
/** The headline "Win" from a streak needs at least this many strong scores in a row. */
export const HEADLINE_MIN_STREAK = 3;
/** Best and weakest semester on the career summary only count semesters with at least this many GPA credits. */
export const BEST_SEMESTER_MIN_CREDITS = 3;

// ---------------------------------------------------------------------------
// What a score means

/** Where a "strong" score starts, for streaks and records. */
export const STRONG_SCORE_PERCENT = 90;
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
/** "Your recent average" in Targets is the last this many scores in each category still to come. */
export const RECENT_WINDOW = 3;
/** Improving or slipping: a change smaller than this many points is "Steady". */
export const DIRECTION_STEADY_WITHIN = 2;
/** A course grade has to move at least this many points to be named in the GPA-over-time sentence. */
export const IMPACT_MIN_MOVE = 2;
/** Weekly averages whose best and worst week are closer than this many points "have barely moved". */
export const WEEKLY_FLAT_WITHIN = 2;

// ---------------------------------------------------------------------------
// When a difference is real (points)

/** How one course affects another: a gap smaller than this is described as no clear effect. */
export const SPILLOVER_CLEAR_GAP = 2;
/** Submission timing: a gap smaller than this is described as making little difference. */
export const CLASS_CLEAR_GAP = 2;
/** Scores by day of the week: best and worst days closer than this are not a pattern. */
export const WEEKDAY_MIN_GAP = 3;
/** Exam warning: exams within this many points of the quiz and homework average are "in line" with it. */
export const EXAM_IN_LINE_WITHIN = 2;
/** Exam warning: quiz and homework work before an exam "predicted" it when the two are this close. */
export const EARLY_WARNING_BAND = 4;
/** Exam warning: how many of the latest quizzes are checked for a slide... */
export const EARLY_WARNING_RECENT_QUIZZES = 3;
/** ...and how many points they have to fall, first to last, to raise a flag. */
export const EARLY_WARNING_DROP = 3;
/** What's working: the best timing group must beat the weakest group by this many points. */
export const WORKING_MIN_GAP = 2;
/** What's working: busy weeks count as harmless when they cost no more than this many points. */
export const WORKING_BUSY_TOLERANCE = 2;
/** What's working: a journal tag counts when the week after it beats your normal by this many points. */
export const WORKING_MIN_JOURNAL_DELTA = 2;

// ---------------------------------------------------------------------------
// Targets: how realistic the next letter is, and how safe the current one is

/** A course is "watch" (not yet "at risk") while the required average is at most this many points above its grade. */
export const WATCH_MARGIN = 3;
/** Points above the current average that count as a modest step up rather than a stretch (course narrative). */
export const MODEST_GAP = 3;
/** Needed average at or below the recent average plus this is "Within reach". */
export const WITHIN_REACH_MARGIN = 2;
/** ... and up to this is a "Stretch"; above it, "Unlikely". */
export const STRETCH_MARGIN = 6;
/** Keeping the current letter needs this many points less than the recent average to be "Safe". */
export const KEEP_SAFE_MARGIN = 5;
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
/** Estimated hours for an assignment with no estimate. */
export const DEFAULT_ITEM_HOURS = 1;

// ---------------------------------------------------------------------------
// Lists

/** Rows in "Assignments that cost you the most". */
export const LEADERBOARD_SIZE = 5;
/** "What's still worth the most": assignments worth less than this share of their course are left out. */
export const OUTLOOK_MIN_SHARE = 0.5;

// ---------------------------------------------------------------------------
// Planner

/** Priority score for one assignment: how much each signal counts (they add up to 1). */
export const PRIORITY_WEIGHTS = {
  urgency: 0.4,
  gradeWeight: 0.3,
  targetGap: 0.2,
  effort: 0.1,
};
export const PRIORITY_SCALES = {
  /** Share of final grade (%) that counts as maximally important. */
  weightFullAt: 20,
  /** Points below target that count as maximally behind. */
  gapFullAt: 10,
  /** Hours of work per remaining day that counts as maximally heavy. */
  effortFullAtHoursPerDay: 3,
};
/** A personal pattern must cost or gain at least this many points before the plan builds advice on it. */
export const PLAN_MIN_EFFECT = 2;
/** Recommendations kept per time frame. */
export const PLAN_CAPS = { week: 5, month: 3, semester: 3 } as const;
/** A low score this far under the course average triggers "what to do on the next one"... */
export const PLAN_LOW_SCORE_DROP = 10;
/** ...if it is this recent (days)... */
export const PLAN_LOW_SCORE_DAYS = 10;
/** ...and the course has at least this many scores to average. */
export const PLAN_LOW_SCORE_MIN_SCORES = 5;
/** A journal tag repeated at least this many times, with one coming up, gets a "plan around it" step. */
export const PLAN_REPEAT_TAG_MIN = 2;
/** The fading-weekly-average step needs at least this many weeks with scores. */
export const PLAN_TREND_MIN_WEEKS = 6;
/** How far ahead "this week" looks (days, counting today). */
export const PLAN_WEEK_DAYS = 7;
/** How far ahead "this month" looks (days, counting today). */
export const PLAN_MONTH_DAYS = 28;
/** Exam prep: days of preparation by default, and the extra days each warning sign adds (up to PLAN_PREP_MAX). */
export const PLAN_PREP_DAYS = 7;
export const PLAN_PREP_EXTRA = 3;
export const PLAN_PREP_MAX = 14;
/** Exams scoring this many points below homework count as a warning sign for exam prep. */
export const PLAN_EXAM_GAP = 5;
/** Flat estimates (final-grade points) for advice the statistics can't measure; see docs/decisions.md. */
export const PLAN_FLAT_PAYOFF = { auditHigh: 1.5, auditMedium: 0.75, dropped: 0.5, noHistory: 2 } as const;
/** 0.1 of a GPA point counts as this many final-grade points when ranking. */
export const PLAN_GPA_TO_POINTS = 10;
/** Early-semester mode: a course with fewer graded assignments than this, or any course before this week, leans on other sources. */
export const PLAN_EARLY_MIN_GRADED = 5;
export const PLAN_EARLY_WEEKS = 3;
/** A syllabus comparison is worth a card when one course puts this many points more on its biggest category than the others. */
export const PLAN_SYLLABUS_GAP = 10;
/** The plan scorecard stays hidden until this many recommendations were followed (marked Done). */
export const PLAN_SCORECARD_MIN = 10;
/** A grade changing by at least this many points rebuilds the plan. */
export const REGEN_GRADE_POINTS = 1;
/** A newly graded assignment worth at least this share of the final grade rebuilds it. */
export const REGEN_NEW_SHARE = 5;
/** A recommendation marked "Not useful" stays out of new plans for this many days. */
export const NOT_USEFUL_DAYS = 21;
/** The study schedule plans this many days ahead. */
export const PLAN_HORIZON_DAYS = 21;
/** Study sessions for one assignment start at most this many days before it is due. */
export const MAX_EARLY_START_DAYS = 14;
/** An assignment is "big" (split into study steps) when it is estimated at more than this many hours... */
export const BIG_ITEM_HOURS = 3;
/** ...or is worth at least this share of the final grade. */
export const BIG_ITEM_SHARE = 10;

// ---------------------------------------------------------------------------
// Freshness

/** How old Canvas grades can get before the app says they may be out of date. */
export const GRADES_STALE_MS = 24 * 60 * 60 * 1000;
/** Canvas auto-sync runs when the last good sync is older than this... */
export const CANVAS_AUTO_SYNC_AFTER_MS = 6 * 60 * 60 * 1000;
/** ...but not more often than this, so a failing Canvas isn't hit on every page view. */
export const CANVAS_RETRY_MS = 15 * 60 * 1000;
/** The Calendar's focus list adds upcoming assignments due within this long that have no study task yet. */
export const DUE_SOON_WINDOW_MS = 48 * 3_600_000;
