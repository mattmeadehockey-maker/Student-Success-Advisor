/**
 * The one line at the top of the Calendar: what is on today's list, and what is due the rest of the
 * week. Pure, so the wording is tested apart from the page.
 */

export interface WeekItem {
  title: string;
  /** "Today", "Tomorrow", "Fri 4": how the day is named in the sentence. */
  dayLabel: string;
}

const MAX_TITLE = 32;
const MAX_TODAY = 2;
const MAX_WEEK = 3;

function short(title: string): string {
  // "Pitchathon (prep 12/2, event 12/7)": the parenthetical is detail the Calendar itself shows.
  const t = title.replace(/\s*\([^)]*\)/g, "").trim() || title.trim();
  return t.length > MAX_TITLE ? `${t.slice(0, MAX_TITLE - 1).trimEnd()}…` : t;
}

/** "A", "A and B", "A, B and C". */
function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

export function calendarLine(todayTasks: string[], weekItems: WeekItem[]): string {
  const todayShown = todayTasks.slice(0, MAX_TODAY).map(short);
  const todayMore = todayTasks.length - todayShown.length;
  const today =
    todayTasks.length === 0
      ? "Nothing on your list today"
      : `Today: ${joinList(todayMore > 0 ? [...todayShown, `${todayMore} more`] : todayShown)}`;

  const weekShown = weekItems.slice(0, MAX_WEEK).map((i) => `${short(i.title)} (${i.dayLabel})`);
  const weekMore = weekItems.length - weekShown.length;
  const week =
    weekItems.length === 0
      ? "nothing else is due this week"
      : `due this week: ${joinList(weekMore > 0 ? [...weekShown, `${weekMore} more`] : weekShown)}`;

  return `${today}; ${week}.`;
}
