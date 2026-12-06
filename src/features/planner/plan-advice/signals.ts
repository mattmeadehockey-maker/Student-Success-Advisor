/**
 * Layer 1, signals: the Statistics page's own numbers, gathered in one place. Plan never repeats their math;
 * it calls the same functions the Statistics tabs call and reads their results.
 */

import type { GradeScaleRow } from "@/shared/gpa";
import { gradebookAudit, type Audit } from "@/features/data/lib/audit";
import { submissionTiming, type SubmissionTiming } from "@/features/insights/lib/canvas-data";
import {
  crunchPenalty,
  earlyWarning,
  examVsHomework,
  journalInsights,
  spillover,
  type Crunch,
  type EarlyWarning,
  type ExamDateRef,
  type ExamHomework,
  type JournalInsights,
  type Spillover,
} from "@/features/insights/lib/drivers";
import type { JournalEntryView } from "@/features/journal/lib/journal-view";
import { focusRanking, lettersOnly, safetyNets, type FocusRanking, type SafetyNets } from "@/features/planner/lib/next";
import { computeStanding, type StandingResult } from "@/features/home/lib/standing";
import type { StatsCourse } from "@/shared/stats/types";
import { semesterArc, type SemesterArc } from "@/features/insights/lib/trajectory";

export interface PlanInputs {
  now: Date;
  /** "YYYY-MM-DD" in the student's time zone. */
  today: string;
  timeZone: string;
  /** The semester being planned. */
  courses: StatsCourse[];
  semesterStart: string | null;
  scaleRows: readonly GradeScaleRow[];
  /** Exam dates from the courses' key dates, and the same with course and title. */
  examDates: string[];
  examKeyDates: ExamDateRef[];
  journal: JournalEntryView[];
  /** The semester before this one (the newest of the others), for early-semester mode; null or missing when none. */
  previous?: { name: string; courses: StatsCourse[]; semesterStart: string | null } | null;
}

export interface Signals {
  crunch: Crunch;
  timing: SubmissionTiming;
  examsHomework: ExamHomework;
  spillover: Spillover;
  early: EarlyWarning;
  arc: SemesterArc;
  focus: FocusRanking;
  safety: SafetyNets;
  audit: Audit;
  journal: JournalInsights;
  standing: StandingResult;
}

export function computeSignals(i: PlanInputs): Signals {
  const ctx = { timeZone: i.timeZone, semesterStart: i.semesterStart };
  return {
    crunch: crunchPenalty(i.courses, i.examDates, ctx),
    timing: submissionTiming(i.courses, ctx),
    examsHomework: examVsHomework(i.courses, ctx),
    spillover: spillover(i.courses, ctx),
    early: earlyWarning(i.courses, i.examKeyDates, ctx, i.now),
    arc: semesterArc(i.courses, i.examDates, ctx),
    focus: lettersOnly(focusRanking(i.courses, i.scaleRows, ctx)),
    safety: safetyNets(i.courses, ctx),
    audit: gradebookAudit(i.courses, { ...ctx, now: i.now }),
    journal: journalInsights(i.courses, i.journal, ctx),
    standing: computeStanding(i.courses, ctx),
  };
}
