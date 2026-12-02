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
