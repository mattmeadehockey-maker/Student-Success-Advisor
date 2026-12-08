import "server-only";
import { db } from "@/shared/db/client";
import { eq, inArray } from "drizzle-orm";
import { keyDates, personalEvents } from "@/shared/db/schema";
import { PERSONAL_COURSE } from "./personal";
import { formatTime, startOfWeek, ymdInTz } from "@/shared/lib/dates";
import { weekLoad, type WeekLoad } from "@/features/planner/plan/load";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";

/** A course as the Calendar shows it: a coloured chip with its code. */
export interface CourseRef {
  id: string;
  code: string;
  /** The official code, shown on hover when `code` is a display name. */
  officialCode?: string;
  color: string;
}

export interface TimelineItem {
  id: string;
  kind: "assignment" | "key-date";
  title: string;
  ymd: string;
  time: string | null;
  course: CourseRef & { name: string };
  status: string | null;
  pointsPossible: number | null;
  isExam: boolean;
  keyDateType: "exam" | "no-class" | "other" | null;
}

export interface TimelineView {
  timezone: string;
  today: string;
  courses: (CourseRef & { name: string })[];
  /** Sorted by day, then time. */
  items: TimelineItem[];
  /** Keyed by Monday "YYYY-MM-DD". */
  weeks: Record<string, WeekLoad>;
}

export async function getTimelineView(): Promise<TimelineView | null> {
  const student = await getCurrentStudent();
  if (!student) return null;
  const tz = student.timezone;
  const bundles = await getCourseBundles(student.id);
  const refs = new Map(
    bundles.map((b) => [b.id, { id: b.id, code: b.code, officialCode: b.officialCode, name: b.name, color: b.color }]),
  );

  const items: (TimelineItem & { sortKey: number })[] = [];
  const loadInputs = new Map<string, { title: string; estimatedHours: number | null }[]>();
  const examKeyDates = new Map<string, number>();

  for (const b of bundles) {
    for (const a of b.assignments) {
      if (!a.dueAt || a.status === "excused") continue;
      const ymd = ymdInTz(a.dueAt, tz);
      const week = startOfWeek(ymd);
      if (!loadInputs.has(week)) loadInputs.set(week, []);
      loadInputs.get(week)!.push({ title: a.title, estimatedHours: a.estimatedHours });
      items.push({
        id: a.id,
        kind: "assignment",
        title: a.title,
        ymd,
        time: formatTime(a.dueAt, tz),
        course: refs.get(b.id)!,
        status: a.status,
        pointsPossible: a.pointsPossible,
        isExam: /\b(exam|midterm|final)\b/i.test(a.title),
        keyDateType: null,
        sortKey: a.dueAt.getTime(),
      });
    }
  }

  // Only this student's courses (an empty list means no rows, not "all rows").
  const courseIdList = [...refs.keys()];
  for (const k of courseIdList.length
    ? db.select().from(keyDates).where(inArray(keyDates.courseId, courseIdList)).all()
    : []) {
    const course = refs.get(k.courseId);
    if (!course) continue;
    if (k.type === "exam") {
      const week = startOfWeek(k.date);
      examKeyDates.set(week, (examKeyDates.get(week) ?? 0) + 1);
    }
    items.push({
      id: k.id,
      kind: "key-date",
      title: k.title,
      ymd: k.date,
      time: null,
      course,
      status: null,
      pointsPossible: null,
      isExam: k.type === "exam",
      keyDateType: k.type,
      sortKey: Date.parse(`${k.date}T00:00:00Z`),
    });
  }

  // Events the student added that belong to no course.
  for (const k of db.select().from(personalEvents).where(eq(personalEvents.studentId, student.id)).all()) {
    if (k.type === "exam") {
      const week = startOfWeek(k.date);
      examKeyDates.set(week, (examKeyDates.get(week) ?? 0) + 1);
    }
    items.push({
      id: k.id,
      kind: "key-date",
      title: k.title,
      ymd: k.date,
      time: null,
      course: PERSONAL_COURSE,
      status: null,
      pointsPossible: null,
      isExam: k.type === "exam",
      keyDateType: k.type,
      sortKey: Date.parse(`${k.date}T00:00:00Z`),
    });
  }

  items.sort((a, b) => a.ymd.localeCompare(b.ymd) || a.sortKey - b.sortKey);

  const weeks: Record<string, WeekLoad> = {};
  const allWeeks = new Set([...loadInputs.keys(), ...examKeyDates.keys()]);
  for (const w of allWeeks) weeks[w] = weekLoad(loadInputs.get(w) ?? [], examKeyDates.get(w) ?? 0);

  return {
    timezone: tz,
    today: ymdInTz(new Date(), tz),
    courses: [...refs.values()],
    items: items.map(stripSortKey),
    weeks,
  };
}

function stripSortKey<T extends { sortKey: number }>(item: T): Omit<T, "sortKey"> {
  const rest: Partial<T> = { ...item };
  delete rest.sortKey;
  return rest as Omit<T, "sortKey">;
}
