/** What Plan's engine produces. Pure data: the page, the snapshot storage and the writing layer all read it. */

import type { TimeFrame } from "./store";

export type { TimeFrame };
export type PlanConfidence = "low" | "medium" | "high";
/** Where a recommendation's evidence comes from, shown on the card. */
export type PlanSource = "this-semester" | "last-semester" | "syllabus" | "calendar";

export type RecipeType =
  | "start-early"
  | "submit-early"
  | "class-spillover"
  | "event-ahead"
  | "after-low-score"
  | "dropped-score"
  | "follow-up"
  | "front-load"
  | "exam-prep"
  | "focus-class"
  | "recurring-event"
  | "push"
  | "protect"
  | "accept"
  | "habit"
  | "syllabus-weight";

/** One fact a recommendation rests on: a number and what it is. The writer may only use these numbers. */
export interface Evidence {
  /** Which signal it came from, e.g. "busy-weeks". */
  signal: string;
  label: string;
  value: number;
  unit: "pts" | "%" | "hours" | "days" | "count" | "exams";
}

/** The task "Add to my tasks" would create, shown in a preview the student edits and confirms. */
export interface TaskProposal {
  title: string;
  courseId: string;
  /** "YYYY-MM-DD" */
  date: string;
  minutes: number;
}

export interface Candidate {
  /** Stable across regenerations: type + course + target date (so feedback carries over). */
  key: string;
  type: RecipeType;
  timeFrame: TimeFrame;
  courseId: string | null;
  code: string | null;
  /** "YYYY-MM-DD" the advice is aimed at (when to start, or the date it is about), or null. */
  targetDate: string | null;
  /** One assignment it is about; at most one recommendation per assignment is kept. */
  itemId: string | null;
  /** Keeps only the best candidate of a group (e.g. "habit": one habit to change). */
  group: string | null;
  /** The action, one sentence (the template; Claude may reword it). */
  text: string;
  /** Why, one sentence with the number. */
  why: string;
  /** A short phrase for "focus of the week", e.g. "start Problem Set 7 early". */
  focus: string;
  /** Expected payoff in final-grade points (0.1 GPA counts as 1 point), and how it reads on the card. */
  payoff: { points: number; label: string };
  evidence: Evidence[];
  confidence: PlanConfidence;
  /** Graded scores behind the evidence; 0 for a calendar fact. */
  sample: number;
  source: PlanSource;
  /** Built in early-semester mode (little data from this semester): shown as "Limited data". */
  early?: boolean;
  /** The Statistics stat to open ("See the stat"). */
  link: { href: string; label: string };
  task: TaskProposal | null;
  score: { payoff: number; urgency: number; confidence: number; total: number };
}

export interface ExamPrepDate {
  courseId: string;
  code: string;
  color: string;
  exam: string;
  examDate: string;
  prepStart: string;
  /** Days of preparation, and why it is longer than the default (empty when it is the default). */
  leadDays: number;
  reasons: string[];
}

export interface CourseTarget {
  courseId: string;
  code: string;
  color: string;
  stance: "push" | "protect" | "accept" | "none";
  /** One sentence with the number behind it. */
  reason: string;
}

export interface PlanResult {
  week: Candidate[];
  month: Candidate[];
  semester: Candidate[];
  examPrep: ExamPrepDate[];
  classTargets: CourseTarget[];
  /** The template "focus of the week" sentence, or null with nothing to focus on. */
  focus: string | null;
}
