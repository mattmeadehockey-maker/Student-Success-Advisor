import { describe, expect, it } from "vitest";
import * as config from "./config";

/**
 * Pins every default in src/lib/config.ts. If a number changes on purpose, change it here too; if a threshold is
 * added to the config, add it here (the second test fails until it is).
 */
const DEFAULTS: Record<string, unknown> = {
  ALL_GRADED_PERCENT: 99.5,
  BABSON_POINTS: {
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
  },
  BEST_SEMESTER_MIN_CREDITS: 3,
  BIG_ITEM_HOURS: 3,
  BIG_ITEM_SHARE: 10,
  CANVAS_AUTO_SYNC_AFTER_MS: 21600000,
  CANVAS_RETRY_MS: 900000,
  CLASS_CLEAR_GAP: 2,
  CONFIDENCE_THRESHOLDS: { low: 5, medium: 15, high: 30 },
  CONSISTENCY_CUTOFF: 8,
  DEFAULT_GRADE_SCALE: [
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
  ],
  DEFAULT_ITEM_HOURS: 1,
  DIRECTION_MIN_SCORES: 4,
  DIRECTION_STEADY_WITHIN: 2,
  DRIVER_MIN_GROUP: 3,
  DUE_SOON_WINDOW_MS: 172800000,
  EARLY_WARNING_BAND: 4,
  EARLY_WARNING_DROP: 3,
  EARLY_WARNING_MIN_BEFORE: 2,
  EARLY_WARNING_RECENT_QUIZZES: 3,
  EXAM_HOMEWORK_MIN_EXAMS: 1,
  EXAM_HOMEWORK_MIN_HOMEWORK: 2,
  EXAM_HOMEWORK_OVERALL_MIN_EXAMS: 2,
  EXAM_IN_LINE_WITHIN: 2,
  FALLBACK_PASSING_PERCENT: 60,
  GRADES_STALE_MS: 86400000,
  HEADLINE_MIN_STREAK: 3,
  BUSY_WEEK_EXAMS: 2,
  BUSY_WEEK_HOURS: 18,
  IMPACT_MIN_MOVE: 2,
  IMPACT_START_SCORES: 3,
  JOURNAL_WINDOW_DAYS: 7,
  KEEP_SAFE_MARGIN: 5,
  LATE_PENALTY_HIGH_SHARE: 10,
  LATE_PENALTY_MEDIUM_SHARE: 3,
  LEADERBOARD_SIZE: 5,
  MAX_EARLY_START_DAYS: 14,
  MODEST_GAP: 3,
  MOMENTUM_MARGIN: 3,
  MOMENTUM_WINDOW: 3,
  MOSTLY_GRADED_PERCENT: 85,
  NOT_USEFUL_DAYS: 21,
  OUTLIER_HIGH_SD: 3,
  OUTLIER_MEDIUM_SD: 2.5,
  OUTLIER_MIN_DROP: 10,
  OUTLIER_MIN_SCORES: 5,
  OUTLIER_SD: 2,
  OUTLOOK_MIN_SHARE: 0.5,
  PLAN_CAPS: { week: 5, month: 3, semester: 3 },
  PLAN_EARLY_MIN_GRADED: 5,
  PLAN_EARLY_WEEKS: 3,
  PLAN_EXAM_GAP: 5,
  PLAN_FLAT_PAYOFF: { auditHigh: 1.5, auditMedium: 0.75, dropped: 0.5, noHistory: 2 },
  PLAN_GPA_TO_POINTS: 10,
  PLAN_HORIZON_DAYS: 21,
  PLAN_LOW_SCORE_DAYS: 10,
  PLAN_LOW_SCORE_DROP: 10,
  PLAN_LOW_SCORE_MIN_SCORES: 5,
  PLAN_MIN_EFFECT: 2,
  PLAN_MONTH_DAYS: 28,
  PLAN_PREP_DAYS: 7,
  PLAN_PREP_EXTRA: 3,
  PLAN_PREP_MAX: 14,
  PLAN_REPEAT_TAG_MIN: 2,
  PLAN_SCORECARD_MIN: 10,
  PLAN_SYLLABUS_GAP: 10,
  PLAN_TREND_MIN_WEEKS: 6,
  PLAN_WEEK_DAYS: 7,
  PRIORITY_SCALES: { weightFullAt: 20, gapFullAt: 10, effortFullAtHoursPerDay: 3 },
  PRIORITY_WEIGHTS: { urgency: 0.4, gradeWeight: 0.3, targetGap: 0.2, effort: 0.1 },
  RECENT_WINDOW: 3,
  RECORDS_MIN_IMPROVEMENT: 1,
  RECORDS_MIN_PER_HALF: 3,
  REGEN_GRADE_POINTS: 1,
  REGEN_NEW_SHARE: 5,
  SCORE_AIM_STRETCH_MARGIN: 3,
  SPILLOVER_CLEAR_GAP: 2,
  STREAK_MIN: 2,
  STRETCH_MARGIN: 6,
  STRONG_SCORE_PERCENT: 90,
  SUSPECT_DROP: 40,
  SUSPECT_DROP_PARTICIPATION: 25,
  SUSPECT_MIN_OTHERS: 3,
  TIMING_FEW_DAYS_HOURS: 72,
  TIMING_LAST_MINUTE_HOURS: 2,
  TIMING_SAME_DAY_HOURS: 24,
  WAITING_FOR_SCORE_DAYS: 14,
  UNGRADED_HIGH_DAYS: 28,
  UNGRADED_MEDIUM_DAYS: 21,
  WATCH_MARGIN: 3,
  WEEKDAY_MIN_GAP: 3,
  WEEKLY_FLAT_WITHIN: 2,
  WEIGHT_HIGH: 10,
  WEIGHT_MEDIUM: 3,
  WEIGHT_TOLERANCE: 0.5,
  WITHIN_REACH_MARGIN: 2,
  WORKING_BUSY_TOLERANCE: 2,
  WORKING_MIN_GAP: 2,
  WORKING_MIN_JOURNAL_DELTA: 2,
};

describe("config defaults", () => {
  for (const [name, value] of Object.entries(DEFAULTS)) {
    it(`${name} defaults to ${JSON.stringify(value).slice(0, 60)}`, () => {
      expect((config as Record<string, unknown>)[name]).toEqual(value);
    });
  }

  it("has a pinned default for every threshold it exports", () => {
    expect(Object.keys(config).sort()).toEqual(Object.keys(DEFAULTS).sort());
  });

  it("lists letter cutoffs from highest to lowest, each with GPA points", () => {
    const mins = config.DEFAULT_GRADE_SCALE.map((e) => e.minPercent);
    expect(mins).toEqual([...mins].sort((a, b) => b - a));
    for (const e of config.DEFAULT_GRADE_SCALE) expect(config.BABSON_POINTS[e.letter]).toBeTypeOf("number");
  });

  it("keeps the confidence levels and audit severities in rising order", () => {
    const { low, medium, high } = config.CONFIDENCE_THRESHOLDS;
    expect(low < medium && medium < high).toBe(true);
    expect(config.WAITING_FOR_SCORE_DAYS < config.UNGRADED_MEDIUM_DAYS).toBe(true);
    expect(config.UNGRADED_MEDIUM_DAYS < config.UNGRADED_HIGH_DAYS).toBe(true);
    expect(config.OUTLIER_SD < config.OUTLIER_MEDIUM_SD && config.OUTLIER_MEDIUM_SD < config.OUTLIER_HIGH_SD).toBe(
      true,
    );
    const w = config.PRIORITY_WEIGHTS;
    expect(w.urgency + w.gradeWeight + w.targetGap + w.effort).toBeCloseTo(1);
  });
});
