import "server-only";
import { db } from "@/shared/db/client";
import { eq, inArray } from "drizzle-orm";
import { keyDates, personalEvents } from "@/shared/db/schema";
import { labelCourse } from "./personal";
import { expandEvent, type Repeat } from "@/features/planner/plan/occurrences";
import { addDays, formatTime, startOfWeek, ymdInTz } from "@/shared/lib/dates";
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

/** What an event the student made carries beyond the basics; null on assignments and syllabus dates. */
export interface MyEvent {
  /** The saved event (one row), whichever repeat this item is. */
  id: string;
  /** The first day of the occurrence this item belongs to. */
  startYmd: string;
  date: string;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  location: string | null;
  notes: string | null;
  repeat: Repeat;
  repeatUntil: string | null;
  courseId: string;
  label: string;
}

/** "9:30 AM" from "09:30". */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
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
  mine: MyEvent | null;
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
        mine: null,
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
      mine: null,
      sortKey: Date.parse(`${k.date}T00:00:00Z`),
    });
  }

  // Events the student made: tied to a course or wearing a label, with times, repeats and more.
  const today = ymdInTz(new Date(), tz);
  const horizon = addDays(today, 400);
  for (const k of db.select().from(personalEvents).where(eq(personalEvents.studentId, student.id)).all()) {
    const course = (k.courseId && refs.get(k.courseId)) || labelCourse(k.label);
    const time = k.startTime ? `${clockLabel(k.startTime)}${k.endTime ? ` – ${clockLabel(k.endTime)}` : ""}` : null;
    const mine: MyEvent = {
      id: k.id,
      startYmd: k.date,
      date: k.date,
      endDate: k.endDate,
      startTime: k.startTime,
      endTime: k.endTime,
      location: k.location,
      notes: k.notes,
      repeat: k.repeat,
      repeatUntil: k.repeatUntil,
      courseId: k.courseId ?? "",
      label: k.label ?? "personal",
    };
    for (const o of expandEvent(k, horizon)) {
      if (k.type === "exam" && o.ymd === o.startYmd) {
        const week = startOfWeek(o.ymd);
        examKeyDates.set(week, (examKeyDates.get(week) ?? 0) + 1);
      }
      items.push({
        id: `${k.id}@${o.ymd}`,
        kind: "key-date",
        title: k.title,
        ymd: o.ymd,
        time,
        course,
        status: null,
        pointsPossible: null,
        isExam: k.type === "exam",
        keyDateType: k.type,
        mine: { ...mine, startYmd: o.startYmd },
        sortKey: Date.parse(`${o.ymd}T${k.startTime ?? "00:00"}:00Z`),
      });
    }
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
