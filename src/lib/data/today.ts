import "server-only";
import { and, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { summarizeCourse, toGradeInput } from "@/lib/db/mappers";
import { keyDates, tasks, type Assignment } from "@/lib/db/schema";
import { addDays, formatDay, formatTime, ymdInTz } from "@/lib/dates";
import { itemShareOfFinal } from "@/lib/grades";
import { priorityReasons, priorityScore, type PriorityInput } from "@/lib/plan/priority";
import { getCourseBundles, getCurrentStudent } from "./courses";

const DUE_WINDOW_MS = 48 * 3_600_000;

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
}

export interface TodayView {
  studentName: string;
  todayLabel: string;
  entries: TodayEntry[];
  week: StripDay[];
}

export async function getTodayView(): Promise<TodayView | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const tz = student.timezone;
  const now = new Date();
  const today = ymdInTz(now, tz);
  const bundles = await getCourseBundles(student.id);

  // Per-course context for priority inputs.
  const ctx = new Map(
    bundles.map((b) => {
      const summary = summarizeCourse(b, now);
      return [
        b.id,
        {
          ref: { id: b.id, code: b.code, color: b.color },
          input: toGradeInput(b),
          currentPercent: summary.current.percent,
          targetPercent: summary.targetPercent,
        },
      ];
    }),
  );
  const assignmentById = new Map<string, Assignment>(bundles.flatMap((b) => b.assignments.map((a) => [a.id, a])));

  const priorityFor = (courseId: string, a: Assignment | null, fallbackHours: number | null): PriorityInput => {
    const c = ctx.get(courseId)!;
    return {
      dueAt: a?.dueAt ?? null,
      shareOfFinal: a ? itemShareOfFinal(c.input, a.id) : 0,
      currentPercent: c.currentPercent,
      targetPercent: c.targetPercent,
      estimatedHours: a?.estimatedHours ?? fallbackHours,
    };
  };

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
      forAssignment: a?.title ?? null,
      course: ctx.get(t.courseId)!.ref,
      done: t.done,
      carriedOver: t.scheduledFor < today,
      estimatedMinutes: t.estimatedMinutes,
      score: priorityScore(p, now, tz).score,
      reasons: priorityReasons(p, now, tz),
    });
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
  const keyDateRows = db
    .select()
    .from(keyDates)
    .where(and(gte(keyDates.date, days[0]), lte(keyDates.date, days[6])))
    .all()
    .filter((k) => courseIds.has(k.courseId));
  for (const k of keyDateRows) {
    byDay.get(k.date)?.push({ id: k.id, title: k.title, kind: "key-date", time: null, course: ctx.get(k.courseId)!.ref });
  }

  return {
    studentName: student.name,
    todayLabel: formatDay(today, { weekday: "long", month: "long", day: "numeric" }),
    entries,
    week: days.map((d, i) => ({
      ymd: d,
      label:
        i === 0
          ? "Today"
          : i === 1
            ? "Tomorrow"
            : `${formatDay(d, { weekday: "short" })} ${formatDay(d, { day: "numeric" })}`,
      isToday: i === 0,
      items: byDay.get(d)!,
    })),
  };
}
