/**
 * Calendar-day helpers that work in the student's time zone.
 *
 * Calendar days are "YYYY-MM-DD" strings; instants are Dates. Converting an
 * instant to a day always goes through an IANA zone, so "today" and "due
 * Thursday" mean the student's Thursday regardless of the server's zone.
 * Day arithmetic is done on UTC day numbers, which has no DST surprises.
 */

const DAY_MS = 86_400_000;

/** The calendar day an instant falls on in `timeZone`. */
export function ymdInTz(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function toUtcMidnight(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(ymd: string, days: number): string {
  return new Date(toUtcMidnight(ymd).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** b − a in whole calendar days. */
export function daysBetween(a: string, b: string): number {
  return Math.round((toUtcMidnight(b).getTime() - toUtcMidnight(a).getTime()) / DAY_MS);
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(ymd: string): number {
  return (toUtcMidnight(ymd).getUTCDay() + 6) % 7;
}

/** Monday of the week containing `ymd`. */
export function startOfWeek(ymd: string): string {
  return addDays(ymd, -weekdayIndex(ymd));
}

/** "Thu, Dec 3" (or with options). */
export function formatDay(
  ymd: string,
  options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" },
): string {
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(toUtcMidnight(ymd));
}

export function formatTime(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(instant);
}

/** "Overdue", "Due today 11:59 PM", "Due tomorrow", "Due Thu", "Due Dec 14". */
export function dueLabel(due: Date, now: Date, timeZone: string): string {
  if (due.getTime() < now.getTime()) return "Overdue";
  const days = daysBetween(ymdInTz(now, timeZone), ymdInTz(due, timeZone));
  if (days === 0) return `Due today ${formatTime(due, timeZone)}`;
  if (days === 1) return "Due tomorrow";
  if (days < 7) return `Due ${formatDay(ymdInTz(due, timeZone), { weekday: "short" })}`;
  return `Due ${formatDay(ymdInTz(due, timeZone), { month: "short", day: "numeric" })}`;
}

/** "2026-12" for a day. */
export function monthOf(ymd: string): string {
  return ymd.slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export function isValidMonth(s: string | undefined): s is string {
  return !!s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/**
 * Weeks (Mon–Sun) covering a month, as arrays of 7 days. Days outside the
 * month are included to fill the first and last week.
 */
export function monthGrid(month: string): string[][] {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks: string[][] = [];
  for (let start = startOfWeek(first); start <= last; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

// ---------------------------------------------------------------------------
// Validation and wall-clock → instant
// ---------------------------------------------------------------------------

/** A real calendar day in YYYY-MM-DD form (rejects 2026-02-30). */
export function isValidYmd(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

/** "HH:MM", 24-hour. */
export function isValidTime(s: string | null | undefined): s is string {
  return !!s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** Milliseconds `timeZone` is ahead of UTC at `instant`. */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The instant when the clock in `timeZone` reads `ymd` `time` ("HH:MM").
 * Times that don't exist (DST spring-forward gap) land just after the gap.
 */
export function instantInTz(ymd: string, time: string, timeZone: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes settle the offset on either side of a DST change.
  let guess = wall - zoneOffsetMs(new Date(wall), timeZone);
  guess = wall - zoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

/** "HH:MM" of an instant in `timeZone`. */
export function timeInTz(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    instant,
  );
}

// ---------------------------------------------------------------------------
// Term-relative dates ("Week 7, Thursday")
// ---------------------------------------------------------------------------

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type Weekday = (typeof WEEKDAYS)[number];
/** Used when a syllabus gives only a week number. */
export const DEFAULT_RELATIVE_WEEKDAY: Weekday = "fri";

/**
 * Week 1 is the Monday–Sunday week containing the term start date, so "Week 1
 * Friday" is the first Friday of term even when classes start on a Wednesday.
 */
export function resolveTermWeek(termStartDate: string, week: number, weekday: Weekday | null): string {
  const day = WEEKDAYS.indexOf(weekday ?? DEFAULT_RELATIVE_WEEKDAY);
  return addDays(startOfWeek(termStartDate), (week - 1) * 7 + day);
}
