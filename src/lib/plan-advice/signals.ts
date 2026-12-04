/**
 * Layer 1, signals: the Statistics page's own numbers, gathered in one place. Plan never repeats their math;
 * it calls the same functions the Statistics tabs call and reads their results.
 */

import type { GradeScaleRow } from "@/lib/gpa";
import { gradebookAudit, type Audit } from "@/lib/stats/audit";
import { realStrengths, submissionTiming, type RealStrengths, type SubmissionTiming } from "@/lib/stats/canvas-data";
import {
  bounceBack,
  crunchPenalty,
  earlyWarning,
  examVsHomework,
  journalInsights,
  spillover,
  type BounceBack,
  type Crunch,
  type EarlyWarning,
  type ExamDateRef,
  type ExamHomework,
  type JournalInsights,
  type Spillover,
} from "@/lib/stats/drivers";
import type { JournalEntryView } from "@/lib/stats/journal-view";
import { focusRanking, safetyNets, type FocusRanking, type SafetyNets } from "@/lib/stats/next";
import { computeStanding, type StandingResult } from "@/lib/stats/standing";
import type { StatsCourse } from "@/lib/stats/types";
import { semesterArc, type SemesterArc } from "@/lib/stats/trajectory";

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
  bounce: BounceBack;
  early: EarlyWarning;
  arc: SemesterArc;
  strengths: RealStrengths;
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
    bounce: bounceBack(i.courses, ctx),
    early: earlyWarning(i.courses, i.examKeyDates, ctx, i.now),
    arc: semesterArc(i.courses, i.examDates, ctx),
    strengths: realStrengths(i.courses, ctx),
    focus: focusRanking(i.courses, i.scaleRows, ctx),
    safety: safetyNets(i.courses, ctx),
    audit: gradebookAudit(i.courses, { ...ctx, now: i.now }),
    journal: journalInsights(i.courses, i.journal, ctx),
    standing: computeStanding(i.courses, ctx),
  };
}
