/**
 * Numbers the statistics share. Keep them here so a threshold changes in one place.
 */

/**
 * How many graded scores a statistic needs before it is shown, and how sure we sound about it:
 * under `low` the statistic is hidden ("Not enough data yet"), then Low, Medium, High.
 */
export const CONFIDENCE_THRESHOLDS = { low: 5, medium: 15, high: 30 } as const;

/** Where "good" starts for streaks and personal records. */
export const STRONG_SCORE_PERCENT = 90;

/** Momentum: the average of this many most recent scores is compared with the course's average. */
export const MOMENTUM_WINDOW = 3;
/** Percentage points the recent average must differ by to count as Rising or Slipping. */
export const MOMENTUM_MARGIN = 3;
/** Consistency: a course's scores spread wider than this (standard deviation, in points) are "Up-and-down". */
export const CONSISTENCY_CUTOFF = 8;

// ---------------------------------------------------------------------------
// Section 3, "What drives your grades"

/** A comparison (heavy vs light weeks, before vs after) needs at least this many scores on each side. */
export const DRIVER_MIN_GROUP = 3;
/** Exam vs homework, per course: how many of each a course needs before its gap is shown. */
export const EXAM_HOMEWORK_MIN_EXAMS = 1;
export const EXAM_HOMEWORK_MIN_HOMEWORK = 2;
/** Early warning: quiz and homework work before an exam "predicted" it when the two are this close (points). */
export const EARLY_WARNING_BAND = 4;
/** Early warning: the last 3 quizzes have to fall by at least this many points to raise a flag. */
export const EARLY_WARNING_DROP = 3;
/** Early warning: how many quiz or homework scores must come before an exam for it to be compared. */
export const EARLY_WARNING_MIN_BEFORE = 2;
/** Journal insights: work due within this many days after an entry counts as "after" it. */
export const JOURNAL_WINDOW_DAYS = 7;
/** Spillover: a gap smaller than this (points) is described as no clear effect. */
export const SPILLOVER_CLEAR_GAP = 2;

// ---------------------------------------------------------------------------
// Section 3 and 2, the statistics that use what Canvas says about the class and about submissions

/** Real strengths: a course needs this many graded assignments with class statistics before it is compared. */
export const CLASS_MIN_ITEMS = 3;
/** Real strengths: a gap smaller than this (points) is described as in line with the class. */
export const CLASS_CLEAR_GAP = 2;
/** Submission timing, in hours before the deadline: the edges of the buckets. */
export const TIMING_LAST_MINUTE_HOURS = 2;
export const TIMING_SAME_DAY_HOURS = 24;
export const TIMING_FEW_DAYS_HOURS = 72;
/** Audit: submitted work still without a grade after this many days is flagged. */
export const UNGRADED_AFTER_DAYS = 14;
export const UNGRADED_MEDIUM_DAYS = 21;
export const UNGRADED_HIGH_DAYS = 28;

// ---------------------------------------------------------------------------
// Section 8, personal records

/** Most improved course: a course needs this many scores in each half (first half vs second half). */
export const RECORDS_MIN_PER_HALF = 3;
/** Most improved course: the second half must beat the first by at least this many points to count. */
export const RECORDS_MIN_IMPROVEMENT = 1;
/** A streak shorter than this isn't worth calling a streak. */
export const STREAK_MIN = 2;

// ---------------------------------------------------------------------------
// Section 0, headline strip

/** A win from a streak needs at least this many strong scores in a row. */
export const HEADLINE_MIN_STREAK = 3;
/** "What's working": the best timing group must beat the weakest group by this many points. */
export const WORKING_MIN_GAP = 2;
/** "What's working": heavy weeks count as harmless when they cost no more than this many points. */
export const WORKING_HEAVY_TOLERANCE = 2;
/** "What's working": a journal tag counts when the week after it beats your normal by this many points. */
export const WORKING_MIN_JOURNAL_DELTA = 2;

// ---------------------------------------------------------------------------
// Plan (recommendations built from the statistics)

/** A personal pattern must cost or gain at least this many points before Plan builds advice on it. */
export const PLAN_MIN_EFFECT = 2;
/** Recommendations kept per time frame. */
export const PLAN_CAPS = { week: 5, month: 3, semester: 3 } as const;
/** A low score this far under the course average triggers "what to do on the next one". */
export const PLAN_LOW_SCORE_DROP = 10;
/** The low score must be this recent (days). */
export const PLAN_LOW_SCORE_DAYS = 10;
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

/** Early-semester mode: a course with fewer graded items than this, or any course before this week, leans on other sources. */
export const PLAN_EARLY_MIN_GRADED = 5;
export const PLAN_EARLY_WEEKS = 3;
/** A syllabus comparison is worth a card when one class puts this many points more on its biggest category than the others. */
export const PLAN_SYLLABUS_GAP = 10;
/** The plan scorecard stays hidden until this many recommendations were followed (marked Done). */
export const PLAN_SCORECARD_MIN = 10;
