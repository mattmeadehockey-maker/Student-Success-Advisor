/**
 * Which notifications are true right now, worked out from the student's data. Pure: the caller passes what it knows and
 * a clock, and gets back every notification that should be showing. The store (./store.ts) keeps them and marks the
 * ones that are no longer true as resolved.
 */

import {
  BIG_ITEM_SHARE,
  CANVAS_STALE_DAYS,
  DEADLINE_ALERT_DAYS,
  EXAM_HEADSUP_DAYS,
  SEMESTER_WEEKS,
} from "@/shared/config";

export type NotificationKind = "transcript" | "deadline" | "grade" | "canvas" | "school";

/** The kinds a student can turn on or off in Settings → Account, in the order shown there. */
export const NOTIFICATION_CHOICES: readonly { kind: NotificationKind; label: string; detail: string }[] = [
  { kind: "deadline", label: "Big deadlines", detail: "An exam or a large assignment due in the next few days." },
  { kind: "grade", label: "Grades", detail: "A new score posted, or a course dropped under the goal you set." },
  { kind: "transcript", label: "Transcript reminders", detail: "A semester ended and your transcript is out of date." },
  {
    kind: "canvas",
    label: "School site problems",
    detail: "Checking your school site failed, or hasn't run in a while.",
  },
];

/** Drops the notifications whose kind the student turned off. */
export function withoutTurnedOff(due: readonly DueNotification[], off: readonly string[]): DueNotification[] {
  if (off.length === 0) return [...due];
  const skip = new Set(off);
  return due.filter((n) => !skip.has(n.kind));
}

export interface DueNotification {
  key: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string;
}

export interface DueInput {
  now: Date;
  timeZone: string;
  semesters: {
    id: string;
    name: string;
    /** When its courses start (the earliest term start), or null. */
    start: Date | null;
    /** The latest due date among its assignments, or null. */
    lastDue: Date | null;
  }[];
  /** When the newest transcript was applied, or null if none has been. */
  lastTranscriptAt: Date | null;
  /** Work not handed in yet that has a due date. `share` is its percent of the course grade when known. */
  deadlines: {
    id: string;
    courseId: string;
    course: string;
    title: string;
    dueAt: Date;
    exam: boolean;
    share: number | null;
    /**
     * For an exam: what it takes on this exam, against `label` (the goal letter, or the current letter when there is
     * no goal). Null when it can't be worked out (pass/fail, no scores yet and no goal).
     */
    needed?: { kind: "safe" | "needs" | "out"; percent: number; label: string; goal: boolean } | null;
  }[];
  /** Courses graded by letter that have a standing today. */
  grades: {
    id: string;
    code: string;
    letter: string | null;
    goal: string;
    percent: number | null;
    targetPercent: number;
  }[];
  /** Null when the student has not connected Canvas. */
  canvas: { lastSyncedAt: Date | null; lastError: string | null } | null;
}

const DAY = 24 * 60 * 60 * 1000;

/** When a semester is taken to have ended: the later of its last due date and its start plus SEMESTER_WEEKS weeks. */
export function semesterEnd(s: { start: Date | null; lastDue: Date | null }): Date | null {
  const byStart = s.start ? new Date(s.start.getTime() + SEMESTER_WEEKS * 7 * DAY) : null;
  if (byStart && s.lastDue) return byStart > s.lastDue ? byStart : s.lastDue;
  return byStart ?? s.lastDue;
}

/** The sentence about what an exam needs, kind when it is out of reach. */
export function neededText(n: NonNullable<DueInput["deadlines"][number]["needed"]> | null | undefined): string | null {
  if (!n) return null;
  const about = Math.ceil(n.percent);
  const verb = n.goal ? `To reach your ${n.label} goal` : `To hold your ${n.label}`;
  if (n.kind === "safe") return n.goal ? `You're on track for your ${n.label} goal.` : `Your ${n.label} looks safe.`;
  if (n.kind === "needs") return `${verb} you need about ${about}% on it.`;
  return `${n.goal ? `Your ${n.label} goal` : `Your ${n.label}`} is a stretch from here, so it would take more than 100% on this alone. Do your best; every point still helps.`;
}

export function dueNotifications(i: DueInput): DueNotification[] {
  const out: DueNotification[] = [];
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: i.timeZone }).format(d);

  // The newest semester that has ended and has no transcript applied since it ended (one reminder, not one per term).
  const ended = i.semesters
    .map((s) => ({ s, end: semesterEnd(s) }))
    .filter((x): x is { s: DueInput["semesters"][number]; end: Date } => x.end !== null && x.end <= i.now)
    .sort((a, b) => b.end.getTime() - a.end.getTime())[0];
  if (ended && (i.lastTranscriptAt === null || i.lastTranscriptAt < ended.end)) {
    out.push({
      key: `transcript:${ended.s.id}`,
      kind: "transcript",
      title: `${ended.s.name} has wrapped up. Upload your latest transcript.`,
      body: "A fresh transcript keeps your GPA and credits earned right.",
      href: "/settings/uploads",
    });
  }

  const soon = i.now.getTime() + DEADLINE_ALERT_DAYS * DAY;
  const examSoon = i.now.getTime() + EXAM_HEADSUP_DAYS * DAY;
  for (const d of i.deadlines) {
    if (d.dueAt <= i.now || d.dueAt.getTime() > (d.exam ? examSoon : soon)) continue;
    if (!d.exam && (d.share === null || d.share < BIG_ITEM_SHARE)) continue;
    const worth = d.share !== null && d.share > 0 ? `Worth ${Math.round(d.share)}% of your grade.` : null;
    const need = d.exam ? neededText(d.needed) : null;
    out.push({
      key: `deadline:${d.id}`,
      kind: "deadline",
      title: `${d.course}: ${d.title} is due ${day(d.dueAt)}`,
      body: [worth, need].filter(Boolean).join(" ") || null,
      href: `/courses/${d.courseId}`,
    });
  }

  for (const g of i.grades) {
    if (g.letter === null || g.percent === null || g.percent >= g.targetPercent) continue;
    out.push({
      key: `grade:${g.id}:${g.letter}`,
      kind: "grade",
      title: `${g.code} is at ${g.letter}, below your ${g.goal} goal`,
      body: null,
      href: `/courses/${g.id}`,
    });
  }

  if (i.canvas) {
    const age = i.canvas.lastSyncedAt ? Math.floor((i.now.getTime() - i.canvas.lastSyncedAt.getTime()) / DAY) : null;
    if (i.canvas.lastError) {
      out.push({
        key: "canvas:stale",
        kind: "canvas",
        title: "The last Canvas sync failed",
        body: "Check your Canvas link in Settings → School site.",
        href: "/settings/canvas",
      });
    } else if (age !== null && age >= CANVAS_STALE_DAYS) {
      out.push({
        key: "canvas:stale",
        kind: "canvas",
        title: `Canvas hasn't synced in ${age} days`,
        body: "Your grades may be out of date. Open Settings → School site to sync now.",
        href: "/settings/canvas",
      });
    }
  }
  return out;
}
