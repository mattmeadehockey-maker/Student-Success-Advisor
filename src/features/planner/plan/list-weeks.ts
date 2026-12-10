import { addDays, daysBetween, startOfWeek } from "@/shared/lib/dates";

/**
 * How the List view cuts upcoming days into blocks. The first block runs from today to Sunday (on a Sunday, Sunday
 * through Saturday); every block after it is seven days, so Monday through Sunday on any other day.
 */
export function firstBlockEnd(today: string): string {
  const monday = startOfWeek(today);
  return today === addDays(monday, 6) ? addDays(today, 6) : addDays(monday, 6);
}

/** The first day of the block a day from today onward belongs to. */
export function blockStart(ymd: string, today: string): string {
  const end = firstBlockEnd(today);
  if (ymd <= end) return today;
  const next = addDays(end, 1);
  return addDays(next, 7 * Math.floor(daysBetween(next, ymd) / 7));
}

export function blockEnd(start: string, today: string): string {
  return start === today ? firstBlockEnd(today) : addDays(start, 6);
}

/** "This week", "Next week", otherwise "Week of Dec 21". */
export function blockName(start: string, today: string, dayLabel: (ymd: string) => string): string {
  if (start === today) return "This week";
  if (start === addDays(firstBlockEnd(today), 1)) return "Next week";
  return `Week of ${dayLabel(start)}`;
}
