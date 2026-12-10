import { addDays, addMonths, daysBetween } from "@/shared/lib/dates";

export type Repeat = "none" | "daily" | "weekly" | "monthly";

export interface EventSpan {
  /** First day, "YYYY-MM-DD". */
  date: string;
  /** Last day of a multi-day event; null for one day. */
  endDate: string | null;
  repeat: Repeat;
  repeatUntil: string | null;
}

export interface Occurrence {
  /** The day this item sits on. */
  ymd: string;
  /** The first day of the occurrence it belongs to (equal to `ymd` for a one-day event). */
  startYmd: string;
}

/** Most occurrences one event can produce, so a daily event can't flood the page. */
const MAX_OCCURRENCES = 800;

/** The same day-of-month `n` months on, clamped to the month's end (Jan 31 + 1 month = Feb 28). */
function monthlyStep(first: string, n: number): string {
  const month = addMonths(first.slice(0, 7), n);
  const want = Number(first.slice(8));
  const last = Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8));
  return `${month}-${String(Math.min(want, last)).padStart(2, "0")}`;
}

/**
 * Every day an event lands on, up to `horizon` (a repeating event with no end stops there). A one-off event is always
 * returned whole; a repeating one runs from its first day. Multi-day events give one entry per day.
 */
export function expandEvent(ev: EventSpan, horizon: string): Occurrence[] {
  const span = ev.endDate && ev.endDate > ev.date ? daysBetween(ev.date, ev.endDate) : 0;
  const out: Occurrence[] = [];
  const stop = ev.repeat === "none" ? ev.date : ev.repeatUntil && ev.repeatUntil < horizon ? ev.repeatUntil : horizon;
  for (let k = 0; k < MAX_OCCURRENCES; k++) {
    const start =
      ev.repeat === "none" || k === 0
        ? ev.date
        : ev.repeat === "daily"
          ? addDays(ev.date, k)
          : ev.repeat === "weekly"
            ? addDays(ev.date, 7 * k)
            : monthlyStep(ev.date, k);
    if (start > stop) break;
    for (let d = 0; d <= span; d++) out.push({ ymd: addDays(start, d), startYmd: start });
    if (ev.repeat === "none") break;
  }
  return out;
}
