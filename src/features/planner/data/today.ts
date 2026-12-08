import "server-only";
import { and, eq, gt, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/shared/db/client";
import { keyDates, personalEvents, tasks, type Assignment } from "@/shared/db/schema";
import { PERSONAL_COURSE } from "./personal";
import { addDays, formatDay, formatTime, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import { isPassTarget, itemShareOfFinal, lastChange, scoreGoal } from "@/shared/grades";
import { courseContexts, priorityInputFor } from "@/features/planner/plan/context";
import { priorityReasons, priorityScore } from "@/features/planner/plan/priority";
import { replanFor } from "@/features/planner/plan/service";
import { getOpenReviews, type ReviewView } from "@/features/data/data/canvas";
import { courseHistory, getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { DUE_SOON_WINDOW_MS } from "@/shared/config";
import { effectiveHours } from "@/features/planner/plan/subtasks";

/** "Today", "Tomorrow", or "Fri 4". */
function dayLabel(today: string, d: string): string {
  if (d === today) return "Today";
  if (d === addDays(today, 1)) return "Tomorrow";
  return `${formatDay(d, { weekday: "short" })} ${formatDay(d, { day: "numeric" })}`;
}

export interface CourseRef {
  id: string;
  code: string;
  /** The official code, shown on hover when `code` is a display name. */
  officialCode?: string;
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

/** How a course's current grade moved with its most recent grade. */
export interface GradeChange {
  course: CourseRef;
  /** Percentage points. */
  delta: number;
  /** The most recently graded item, when known. */
  latest: string | null;
}

export interface StripItem {
  id: string;
  title: string;
  kind: "due" | "key-date";
  time: string | null;
  /** The assignment's status, or null for a key date. */
  status: string | null;
  course: CourseRef;
  /** Study hours counted for it (assignments only), where they come from, and the student's own value if any. */
  hours?: number;
  hoursSource?: "yours" | "typical";
  estimatedHours?: number | null;
}

export interface StripDay {
  ymd: string;
  label: string;
  isToday: boolean;
  items: StripItem[];
  /** Estimated hours of work due that day (the Calendar's load rule: 1 hour when an item has no estimate). */
  dueHours: number;
  /** The same hours split by course, for stacking. */
  dueByCourse: { code: string; color: string; hours: number }[];
  /** Study time planned that day, split by course, in hours. */
  plannedByCourse: { code: string; color: string; hours: number }[];
  /** Study time planned that day (tasks, done or not). */
  plannedMinutes: number;
  overCap: boolean;
}

export interface TodayView {
  studentName: string;
  /** No classes added yet (fresh start). */
  noCourses: boolean;
  todayLabel: string;
  entries: TodayEntry[];
  week: StripDay[];
  /** Change in each course's grade since the last grade came in. */
  changes: GradeChange[];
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

  // "Aim for 88%+ ..." for an assignment: what to score to stay on the realistic path to the target.
  const aimReason = (courseId: string, a: Assignment | null): string[] => {
    if (!a) return [];
    const c = ctx.get(courseId)!;
    const goal = scoreGoal(c.input, c.targetPercent, a.id);
    if (!goal || goal.aimPercent === null || goal.aimPercent <= 0) return [];
    return [`Aim for ${goal.aimPercent}%+ to keep ${isPassTarget(c.targetGrade) ? "passing" : c.targetGrade} in reach`];
  };

  // Only this student's courses are ever queried (an empty list means no rows, not "all rows").
  const courseIdList = [...ctx.keys()];
  const taskRows = courseIdList.length
    ? db
        .select()
        .from(tasks)
        .where(and(inArray(tasks.courseId, courseIdList), lte(tasks.scheduledFor, today)))
        .all()
        .filter((t) => t.scheduledFor === today || !t.done)
    : [];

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
      reasons: [...aimReason(t.courseId, a), ...priorityReasons(p, now, tz)],
    });
  }

  // Items due soon whose work is planned on a later day still show, with that day.
  const nextPlanned = new Map<string, string>();
  for (const t of courseIdList.length
    ? db
        .select()
        .from(tasks)
        .where(and(inArray(tasks.courseId, courseIdList), gt(tasks.scheduledFor, today), eq(tasks.done, false)))
        .all()
    : []) {
    const prev = t.assignmentId ? nextPlanned.get(t.assignmentId) : undefined;
    if (t.assignmentId && (!prev || t.scheduledFor < prev)) nextPlanned.set(t.assignmentId, t.scheduledFor);
  }

  for (const b of bundles) {
    for (const a of b.assignments) {
      if (!a.dueAt || a.status !== "upcoming" || coveredAssignments.has(a.id)) continue;
      const ms = a.dueAt.getTime() - now.getTime();
      if (ms < 0 || ms > DUE_SOON_WINDOW_MS) continue;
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
        reasons: [...aimReason(b.id, a), ...priorityReasons(p, now, tz)],
      });
    }
  }

  entries.sort((x, y) => Number(x.done) - Number(y.done) || y.score - x.score);

  // This-week strip: Monday to Sunday of the current week.
  const monday = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byDay = new Map<string, StripItem[]>(days.map((d) => [d, []]));
  const dueHoursByDay = new Map<string, number>();
  const dueByCourseByDay = new Map<string, Map<string, { code: string; color: string; hours: number }>>();
  for (const b of bundles) {
    const ref = ctx.get(b.id)!.ref;
    for (const a of b.assignments) {
      if (!a.dueAt || a.status === "excused") continue;
      const dueDay = ymdInTz(a.dueAt, tz);
      const hours = effectiveHours({
        title: a.title,
        estimatedHours: a.estimatedHours,
        shareOfFinal: itemShareOfFinal(ctx.get(b.id)!.input, a.id),
      });
      if (byDay.has(dueDay)) {
        dueHoursByDay.set(dueDay, (dueHoursByDay.get(dueDay) ?? 0) + hours);
        const perCourse = dueByCourseByDay.get(dueDay) ?? new Map();
        const prev = perCourse.get(b.id) ?? { code: ref.code, color: ref.color, hours: 0 };
        perCourse.set(b.id, { ...prev, hours: prev.hours + hours });
        dueByCourseByDay.set(dueDay, perCourse);
      }
      byDay.get(dueDay)?.push({
        id: a.id,
        title: a.title,
        kind: "due",
        time: formatTime(a.dueAt, tz),
        status: a.status,
        course: ref,
        hours,
        hoursSource: a.estimatedHours != null && a.estimatedHours > 0 ? "yours" : "typical",
        estimatedHours: a.estimatedHours,
      });
    }
  }
  const capMinutes = Math.round(student.dailyHoursCap * 60);
  const plannedByDay = new Map<string, number>();
  const plannedByCourseByDay = new Map<string, Map<string, { code: string; color: string; hours: number }>>();
  for (const t of courseIdList.length
    ? db
        .select()
        .from(tasks)
        .where(
          and(
            inArray(tasks.courseId, courseIdList),
            gte(tasks.scheduledFor, days[0]),
            lte(tasks.scheduledFor, days[6]),
          ),
        )
        .all()
    : []) {
    plannedByDay.set(t.scheduledFor, (plannedByDay.get(t.scheduledFor) ?? 0) + t.estimatedMinutes);
    const ref = ctx.get(t.courseId)?.ref;
    if (ref) {
      const perCourse = plannedByCourseByDay.get(t.scheduledFor) ?? new Map();
      const prev = perCourse.get(t.courseId) ?? { code: ref.code, color: ref.color, hours: 0 };
      perCourse.set(t.courseId, { ...prev, hours: prev.hours + t.estimatedMinutes / 60 });
      plannedByCourseByDay.set(t.scheduledFor, perCourse);
    }
  }

  const keyDateRows = courseIdList.length
    ? db
        .select()
        .from(keyDates)
        .where(and(inArray(keyDates.courseId, courseIdList), gte(keyDates.date, days[0]), lte(keyDates.date, days[6])))
        .all()
    : [];
  for (const k of keyDateRows) {
    byDay.get(k.date)?.push({
      id: k.id,
      title: k.title,
      kind: "key-date",
      time: null,
      status: null,
      course: ctx.get(k.courseId)!.ref,
    });
  }

  for (const k of db
    .select()
    .from(personalEvents)
    .where(
      and(
        eq(personalEvents.studentId, student.id),
        gte(personalEvents.date, days[0]),
        lte(personalEvents.date, days[6]),
      ),
    )
    .all()) {
    byDay.get(k.date)?.push({
      id: k.id,
      title: k.title,
      kind: "key-date",
      time: null,
      status: null,
      course: PERSONAL_COURSE,
    });
  }

  const changes: GradeChange[] = bundles.flatMap((b) => {
    const delta = lastChange(courseHistory(b, now));
    if (delta === null) return [];
    const latest = b.assignments
      .filter((a) => a.gradedAt && a.gradedAt.getTime() <= now.getTime())
      .sort((x, y) => y.gradedAt!.getTime() - x.gradedAt!.getTime())[0];
    return [{ course: ctx.get(b.id)!.ref, delta, latest: latest?.title ?? null }];
  });

  const reviews = await getOpenReviews(student.id);
  return {
    studentName: student.name,
    changes,
    noCourses: bundles.length === 0,
    reviews,
    plan: {
      capMinutes,
      todayMinutes: plannedByDay.get(today) ?? 0,
      overCap: (plannedByDay.get(today) ?? 0) > capMinutes,
    },
    todayLabel: formatDay(today, {
      weekday: "long",
      month: "long",
      day: "numeric",
    }),
    entries,
    week: days.map((d) => ({
      ymd: d,
      label: dayLabel(today, d),
      isToday: d === today,
      items: byDay.get(d)!,
      dueHours: dueHoursByDay.get(d) ?? 0,
      dueByCourse: [...(dueByCourseByDay.get(d)?.values() ?? [])],
      plannedByCourse: [...(plannedByCourseByDay.get(d)?.values() ?? [])],
      plannedMinutes: plannedByDay.get(d) ?? 0,
      overCap: (plannedByDay.get(d) ?? 0) > capMinutes,
    })),
  };
}
