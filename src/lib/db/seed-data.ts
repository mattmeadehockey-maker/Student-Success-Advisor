/**
 * Demo data: one student, four courses, built relative to `now` so the demo
 * always sits in week 15 of a term with finals two weeks out.
 *
 * Pure (no DB access) so it can be unit-tested; seed.ts writes it.
 * Scores are deterministic (hash of the title), not random.
 */

import type { ASSIGNMENT_STATUSES, GRADING_MODES, KEY_DATE_TYPES } from "./schema";

type Status = (typeof ASSIGNMENT_STATUSES)[number];

export interface SeedAssignment {
  title: string;
  category: string;
  dueAt: Date;
  pointsPossible: number;
  score: number | null;
  status: Status;
  isExtraCredit: boolean;
  estimatedHours: number | null;
  gradedAt: Date | null;
}

export interface SeedCourse {
  code: string;
  name: string;
  instructor: string;
  gradingMode: (typeof GRADING_MODES)[number];
  targetGrade: string;
  color: string;
  categories: { name: string; weight: number; dropLowest: number; notes?: string }[];
  assignments: SeedAssignment[];
  keyDates: { title: string; date: string; type: (typeof KEY_DATE_TYPES)[number] }[];
  rules: { description: string; sourceQuote: string }[];
  tasks: { title: string; assignment?: string; scheduledFor: string; estimatedMinutes: number; done: boolean }[];
}

export interface SeedData {
  student: { name: string; timezone: string };
  term: string;
  termStartDate: string;
  courses: SeedCourse[];
}

// ---------------------------------------------------------------------------
// Date helpers (local time of the machine running the seed)
// ---------------------------------------------------------------------------

const DAY = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4 } as const;
type Weekday = keyof typeof DAY;

export function ymd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Monday of the week 14 weeks before `now`, so `now` falls in week 15. */
export function demoTermStart(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 98);
  const mondayOffset = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset);
}

function termLabel(start: Date): string {
  const m = start.getMonth();
  const season = m >= 7 && m <= 11 ? "Fall" : m <= 4 ? "Spring" : "Summer";
  return `${season} ${start.getFullYear()}`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

interface ItemSpec {
  title: string;
  category: string;
  week: number;
  day: Weekday;
  points: number;
  hours?: number;
  /** Due time, default 23:59. */
  at?: [number, number];
  extraCredit?: boolean;
  /** Force a status regardless of date. */
  status?: Status;
  /** Force a score percent (when graded). */
  pct?: number;
}

function buildAssignments(
  specs: ItemSpec[],
  termStart: Date,
  now: Date,
  basePct: number,
): SeedAssignment[] {
  return specs.map((s) => {
    const [h, min] = s.at ?? [23, 59];
    const dueAt = new Date(
      termStart.getFullYear(),
      termStart.getMonth(),
      termStart.getDate() + (s.week - 1) * 7 + DAY[s.day],
      h,
      min,
    );
    const isPast = dueAt.getTime() < now.getTime();
    const daysAgo = (now.getTime() - dueAt.getTime()) / 86_400_000;

    let status: Status = s.status ?? (isPast ? (daysAgo < 3 ? "submitted" : "graded") : "upcoming");
    let score: number | null = null;
    let gradedAt: Date | null = null;

    if (status === "graded") {
      const jitter = (hash(s.title) % 13) - 6; // −6 … +6
      const pct = Math.max(0, Math.min(100, s.pct ?? basePct + jitter));
      score = Math.round(((s.points * pct) / 100) * 2) / 2;
      gradedAt = new Date(Math.min(dueAt.getTime() + 4 * 86_400_000, now.getTime() - 3_600_000));
    }
    if (status === "missing" && !isPast) status = "upcoming";

    return {
      title: s.title,
      category: s.category,
      dueAt,
      pointsPossible: s.points,
      score,
      status,
      isExtraCredit: s.extraCredit ?? false,
      estimatedHours: s.hours ?? null,
      gradedAt,
    };
  });
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export function buildSeedData(now: Date = new Date()): SeedData {
  const termStart = demoTermStart(now);
  const dayOf = (week: number, day: Weekday) =>
    ymd(new Date(termStart.getFullYear(), termStart.getMonth(), termStart.getDate() + (week - 1) * 7 + DAY[day]));
  const today = ymd(now);
  const offset = (days: number) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
  const thanksgiving = { title: "No class — Thanksgiving break", date: dayOf(14, "Thu"), type: "no-class" as const };

  // --- CHEM 201: weighted, drop 2 quizzes, final; behind target ---------------
  const chem: SeedCourse = {
    code: "CHEM 201",
    name: "Organic Chemistry I",
    instructor: "Dr. Priya Patel",
    gradingMode: "weighted",
    targetGrade: "B+",
    color: "#e11d48",
    categories: [
      { name: "Exams", weight: 40, dropLowest: 0 },
      { name: "Final Exam", weight: 25, dropLowest: 0, notes: "Cumulative" },
      { name: "Quizzes", weight: 15, dropLowest: 2, notes: "Two lowest dropped" },
      { name: "Lab Reports", weight: 20, dropLowest: 0 },
    ],
    assignments: buildAssignments(
      [
        { title: "Exam 1", category: "Exams", week: 5, day: "Thu", points: 100, hours: 6, at: [10, 0] },
        { title: "Exam 2", category: "Exams", week: 10, day: "Thu", points: 100, hours: 6, at: [10, 0], pct: 74 },
        { title: "Exam 3", category: "Exams", week: 15, day: "Thu", points: 100, hours: 6, at: [10, 0] },
        { title: "Final Exam", category: "Final Exam", week: 17, day: "Tue", points: 200, hours: 10, at: [8, 0] },
        ...range(1, 13).map((n) => ({
          title: `Quiz ${n}`,
          category: "Quizzes",
          week: n + 1,
          day: "Fri" as const,
          points: 10,
          hours: 0.5,
          at: [9, 0] as [number, number],
          status: n === 7 ? ("missing" as const) : undefined,
        })),
        ...[3, 5, 7, 9, 11, 13, 15].map((w, i) => ({
          title: `Lab Report ${i + 1}`,
          category: "Lab Reports",
          week: w,
          day: "Fri" as const,
          points: 20,
          hours: 3,
        })),
      ],
      termStart,
      now,
      80,
    ),
    keyDates: [thanksgiving, { title: "Last day to withdraw", date: dayOf(10, "Fri"), type: "other" }],
    rules: [
      {
        description: "Final exam score replaces your lowest midterm exam if it is higher.",
        sourceQuote: "If your final exam percentage is higher than your lowest midterm, it will replace that midterm score.",
      },
    ],
    tasks: [
      { title: "Exam 3: re-read notes, ch. 13–15", assignment: "Exam 3", scheduledFor: offset(-1), estimatedMinutes: 60, done: true },
      { title: "Exam 3: practice problems", assignment: "Exam 3", scheduledFor: today, estimatedMinutes: 90, done: false },
    ],
  };

  // --- CS 230: points-based, drop 1 quiz, extra credit, final ----------------
  const cs: SeedCourse = {
    code: "CS 230",
    name: "Data Structures",
    instructor: "Prof. Linh Nguyen",
    gradingMode: "points",
    targetGrade: "A",
    color: "#2563eb",
    categories: [
      { name: "Programming Assignments", weight: 0, dropLowest: 0 },
      { name: "Quizzes", weight: 0, dropLowest: 1, notes: "Lowest quiz dropped" },
      { name: "Exams", weight: 0, dropLowest: 0 },
      { name: "Extra Credit", weight: 0, dropLowest: 0 },
    ],
    assignments: buildAssignments(
      [
        ...range(1, 7).map((n) => ({
          title: `PA${n}`,
          category: "Programming Assignments",
          week: n * 2,
          day: "Fri" as const,
          points: 100,
          hours: 8,
          // PA7 was turned in but isn't graded yet.
          status: n === 7 ? ("submitted" as const) : undefined,
        })),
        { title: "PA8: Hash Maps", category: "Programming Assignments", week: 16, day: "Wed", points: 100, hours: 10 },
        ...range(1, 10).map((n) => ({
          title: `Quiz ${n}`,
          category: "Quizzes",
          week: [2, 3, 4, 5, 7, 9, 10, 12, 13, 15][n - 1],
          day: "Tue" as const,
          points: 20,
          hours: 0.5,
          at: [11, 0] as [number, number],
        })),
        { title: "Midterm", category: "Exams", week: 8, day: "Wed", points: 150, hours: 6, at: [13, 0] },
        { title: "Final Exam", category: "Exams", week: 17, day: "Thu", points: 250, hours: 10, at: [13, 0] },
        { title: "Bug bounty", category: "Extra Credit", week: 11, day: "Fri", points: 15, extraCredit: true, pct: 67 },
      ],
      termStart,
      now,
      93,
    ),
    keyDates: [thanksgiving],
    rules: [],
    tasks: [
      { title: "PA8: design + skeleton", assignment: "PA8: Hash Maps", scheduledFor: today, estimatedMinutes: 60, done: false },
    ],
  };

  // --- HIST 115: weighted, drop 1 reading response, excused item -------------
  const hist: SeedCourse = {
    code: "HIST 115",
    name: "Modern World History",
    instructor: "Dr. Ada Okafor",
    gradingMode: "weighted",
    targetGrade: "B+",
    color: "#d97706",
    categories: [
      { name: "Participation", weight: 10, dropLowest: 0 },
      { name: "Reading Responses", weight: 20, dropLowest: 1, notes: "Lowest response dropped" },
      { name: "Essays", weight: 35, dropLowest: 0 },
      { name: "Midterm", weight: 15, dropLowest: 0 },
      { name: "Final Project", weight: 20, dropLowest: 0 },
    ],
    assignments: buildAssignments(
      [
        { title: "Participation", category: "Participation", week: 16, day: "Fri", points: 100 },
        ...range(1, 12).map((n) => ({
          title: `Reading Response ${n}`,
          category: "Reading Responses",
          week: n + 1,
          day: "Wed" as const,
          points: 10,
          hours: 1,
          status: n === 9 ? ("excused" as const) : undefined,
        })),
        { title: "Essay 1: Industrial Revolution", category: "Essays", week: 6, day: "Fri", points: 100, hours: 6 },
        { title: "Essay 2: Decolonization", category: "Essays", week: 12, day: "Fri", points: 100, hours: 6, pct: 85 },
        { title: "Midterm", category: "Midterm", week: 8, day: "Thu", points: 100, hours: 5, at: [14, 0] },
        { title: "Final Research Project", category: "Final Project", week: 16, day: "Thu", points: 100, hours: 12 },
      ],
      termStart,
      now,
      86,
    ),
    keyDates: [thanksgiving],
    rules: [],
    tasks: [
      { title: "Final project: outline + sources", assignment: "Final Research Project", scheduledFor: today, estimatedMinutes: 45, done: false },
    ],
  };

  // --- STAT 210: points-based, drop 2 homework, final; on track --------------
  const stat: SeedCourse = {
    code: "STAT 210",
    name: "Intro to Statistics",
    instructor: "Dr. Mateo Alvarez",
    gradingMode: "points",
    targetGrade: "A-",
    color: "#059669",
    categories: [
      { name: "Homework", weight: 0, dropLowest: 2, notes: "Two lowest dropped" },
      { name: "Labs", weight: 0, dropLowest: 0 },
      { name: "Exams", weight: 0, dropLowest: 0 },
    ],
    assignments: buildAssignments(
      [
        ...range(1, 14).map((n) => ({
          title: `Homework ${n}`,
          category: "Homework",
          week: n + 1,
          day: "Fri" as const,
          points: 25,
          hours: 1.5,
        })),
        ...[3, 5, 7, 9, 11, 13, 15].map((w, i) => ({
          title: `Lab ${i + 1}`,
          category: "Labs",
          week: w,
          day: "Thu" as const,
          points: 15,
          hours: 2,
        })),
        { title: "Midterm 1", category: "Exams", week: 6, day: "Tue", points: 100, hours: 5, at: [9, 30] },
        { title: "Midterm 2", category: "Exams", week: 11, day: "Tue", points: 100, hours: 5, at: [9, 30] },
        { title: "Final Exam", category: "Exams", week: 17, day: "Wed", points: 200, hours: 10, at: [9, 30] },
      ],
      termStart,
      now,
      91,
    ),
    keyDates: [thanksgiving],
    rules: [],
    tasks: [
      { title: "Homework 14", assignment: "Homework 14", scheduledFor: offset(1), estimatedMinutes: 60, done: false },
    ],
  };

  return {
    student: {
      name: "Demo Student",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York",
    },
    term: termLabel(termStart),
    termStartDate: ymd(termStart),
    courses: [chem, cs, hist, stat],
  };
}
