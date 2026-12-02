import "server-only";
import { and, eq, gt, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { keyDates, tasks, type Assignment } from "@/lib/db/schema";
import { addDays, formatDay, formatTime, ymdInTz } from "@/lib/dates";
import { courseContexts, priorityInputFor } from "@/lib/plan/context";
import { priorityReasons, priorityScore } from "@/lib/plan/priority";
import { replanFor } from "@/lib/plan/service";
import { getOpenReviews, type ReviewView } from "./canvas";
import { getCourseBundles, getCurrentStudent } from "./courses";

const DUE_WINDOW_MS = 48 * 3_600_000;

/** "Today", "Tomorrow", or "Fri 4". */
function dayLabel(today: string, d: string): string {
  if (d === today) return "Today";
  if (d === addDays(today, 1)) return "Tomorrow";
  return `${formatDay(d, { weekday: "short" })} ${formatDay(d, { day: "numeric" })}`;
}

export interface CourseRef {
  id: string;
  code: string;
  color: string;
}

export interface TodayEntry {
  key: string;
  kind: "task" | "deadline";
  taskId: string | null;
  title: string;
  /** For tasks: the assignment it's for. */
  forAssignment: string | null;
  /** For deadlines: when its next open task is planned ("Tomorrow", "Fri 4"), or null if none. */
  plannedLabel: string | null;
  course: CourseRef;
  done: boolean;
  carriedOver: boolean;
  estimatedMinutes: number | null;
  score: number;
  reasons: string[];
}

export interface StripItem {
  id: string;
  title: string;
  kind: "due" | "key-date";
  time: string | null;
  course: CourseRef;
}

export interface StripDay {
  ymd: string;
  label: string;
  isToday: boolean;
  items: StripItem[];
  /** Study time planned that day (tasks, done or not). */
  plannedMinutes: number;
  overCap: boolean;
}

export interface TodayView {
  studentName: string;
  todayLabel: string;
  entries: TodayEntry[];
  week: StripDay[];
  /** Canvas disagreements to settle (section 5). */
  reviews: ReviewView[];
  /** Daily plan cap and today's load (section 6). */
  plan: { capMinutes: number; todayMinutes: number; overCap: boolean };
}

export async function getTodayView(): Promise<TodayView | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const tz = student.timezone;
  const now = new Date();
  const today = ymdInTz(now, tz);
  // Bring the plan up to date first: rolls unfinished work forward, picks up new or changed items.
  replanFor(student.id, now);
  const bundles = await getCourseBundles(student.id);

  const ctx = courseContexts(bundles, now);
  const assignmentById = new Map<string, Assignment>(bundles.flatMap((b) => b.assignments.map((a) => [a.id, a])));
  const priorityFor = (courseId: string, a: Assignment | null, fallbackHours: number | null) =>
    priorityInputFor(ctx.get(courseId)!, a, fallbackHours);

  const courseIds = new Set(ctx.keys());
  const taskRows = db
    .select()
    .from(tasks)
    .where(lte(tasks.scheduledFor, today))
    .all()
    .filter((t) => courseIds.has(t.courseId) && (t.scheduledFor === today || !t.done));

  const entries: TodayEntry[] = [];
  const coveredAssignments = new Set<string>();

  for (const t of taskRows) {
    const a = t.assignmentId ? (assignmentById.get(t.assignmentId) ?? null) : null;
    if (a && !t.done) coveredAssignments.add(a.id);
    const p = priorityFor(t.courseId, a, t.estimatedMinutes / 60);
    entries.push({
      key: `task:${t.id}`,
      kind: "task",
      taskId: t.id,
      title: t.title,
      forAssignment: a && a.title !== t.title ? a.title : null,
      plannedLabel: null,
      course: ctx.get(t.courseId)!.ref,
      done: t.done,
      carriedOver: t.scheduledFor < today,
      estimatedMinutes: t.estimatedMinutes,
      score: priorityScore(p, now, tz).score,
      reasons: priorityReasons(p, now, tz),
    });
  }

  // Items due soon whose work is planned on a later day still show, with that day.
  const nextPlanned = new Map<string, string>();
  for (const t of db.select().from(tasks).where(and(gt(tasks.scheduledFor, today), eq(tasks.done, false))).all()) {
    const prev = t.assignmentId ? nextPlanned.get(t.assignmentId) : undefined;
    if (t.assignmentId && (!prev || t.scheduledFor < prev)) nextPlanned.set(t.assignmentId, t.scheduledFor);
  }

  for (const b of bundles) {
    for (const a of b.assignments) {
      if (!a.dueAt || a.status !== "upcoming" || coveredAssignments.has(a.id)) continue;
      const ms = a.dueAt.getTime() - now.getTime();
      if (ms < 0 || ms > DUE_WINDOW_MS) continue;
      const p = priorityFor(b.id, a, null);
      entries.push({
        key: `due:${a.id}`,
        kind: "deadline",
        taskId: null,
        title: a.title,
        forAssignment: null,
        plannedLabel: nextPlanned.has(a.id) ? dayLabel(today, nextPlanned.get(a.id)!) : null,
        course: ctx.get(b.id)!.ref,
        done: false,
        carriedOver: false,
        estimatedMinutes: a.estimatedHours ? Math.round(a.estimatedHours * 60) : null,
        score: priorityScore(p, now, tz).score,
        reasons: priorityReasons(p, now, tz),
      });
    }
  }

  entries.sort((x, y) => Number(x.done) - Number(y.done) || y.score - x.score);

  // This-week strip: today + next 6 days.
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const byDay = new Map<string, StripItem[]>(days.map((d) => [d, []]));
  for (const b of bundles) {
    const ref = ctx.get(b.id)!.ref;
    for (const a of b.assignments) {
      if (!a.dueAt || a.status === "excused") continue;
      byDay.get(ymdInTz(a.dueAt, tz))?.push({
        id: a.id,
        title: a.title,
        kind: "due",
        time: formatTime(a.dueAt, tz),
        course: ref,
      });
    }
  }
  const capMinutes = Math.round(student.dailyHoursCap * 60);
  const plannedByDay = new Map<string, number>();
  for (const t of db.select().from(tasks).where(and(gte(tasks.scheduledFor, days[0]), lte(tasks.scheduledFor, days[6]))).all()) {
    if (courseIds.has(t.courseId)) plannedByDay.set(t.scheduledFor, (plannedByDay.get(t.scheduledFor) ?? 0) + t.estimatedMinutes);
  }

  const keyDateRows = db
    .select()
    .from(keyDates)
    .where(and(gte(keyDates.date, days[0]), lte(keyDates.date, days[6])))
    .all()
    .filter((k) => courseIds.has(k.courseId));
  for (const k of keyDateRows) {
    byDay.get(k.date)?.push({ id: k.id, title: k.title, kind: "key-date", time: null, course: ctx.get(k.courseId)!.ref });
  }

  const reviews = await getOpenReviews(student.id);
  return {
    studentName: student.name,
    reviews,
    plan: { capMinutes, todayMinutes: plannedByDay.get(today) ?? 0, overCap: (plannedByDay.get(today) ?? 0) > capMinutes },
    todayLabel: formatDay(today, { weekday: "long", month: "long", day: "numeric" }),
    entries,
    week: days.map((d, i) => ({
      ymd: d,
      label: dayLabel(today, d),
      isToday: i === 0,
      items: byDay.get(d)!,
      plannedMinutes: plannedByDay.get(d) ?? 0,
      overCap: (plannedByDay.get(d) ?? 0) > capMinutes,
    })),
  };
}
