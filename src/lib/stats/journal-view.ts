/**
 * What the Statistics page does with journal entries: number them, filter them by tag, and place them on
 * the charts. Pure, so it is unit-tested; the database part is in src/lib/journal.
 *
 * Entries are numbered oldest first across the whole journal, so an entry keeps its number when you
 * switch semesters, and the number on a chart marker is the same number as in the list.
 */

import { instantInTz, ymdInTz } from "@/lib/dates";
import type { JournalImpact, StoredEntry } from "@/lib/journal/journal";
import { weekOfSemester } from "./shared";

export interface JournalEntryView {
  id: string;
  /** 1 for the oldest entry. */
  number: number;
  /** When it was written, milliseconds since the epoch. */
  at: number;
  /** The day the event starts ("YYYY-MM-DD" in the student's time zone): the day written when none was set. */
  day: string;
  /** The last day of a multi-day event, or null. */
  endDay: string | null;
  note: string;
  tag: string;
  impact: JournalImpact | null;
  courseIds: string[];
}

/** `stored` must be oldest first, as listJournal returns it. */
export function numberEntries(stored: readonly StoredEntry[], timeZone: string): JournalEntryView[] {
  return stored.map((e, i) => ({
    id: e.id,
    number: i + 1,
    at: e.createdAt.getTime(),
    day: e.eventStart ?? ymdInTz(e.createdAt, timeZone),
    endDay: e.eventStart ? e.eventEnd : null,
    note: e.note,
    tag: e.tag,
    impact: e.impact,
    courseIds: e.courseIds,
  }));
}

/** The tags in use, most used first, then alphabetical. */
export function tagsIn(entries: readonly JournalEntryView[]): string[] {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.tag, (counts.get(e.tag) ?? 0) + 1);
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
}

/** Newest first, for the list. A null tag means every entry. */
export function entriesForList(entries: readonly JournalEntryView[], tag: string | null): JournalEntryView[] {
  return entries.filter((e) => tag === null || e.tag === tag).sort((a, b) => b.at - a.at || b.number - a.number);
}

/** Entries written between two moments, for markers on a time axis. */
export function entriesBetween(entries: readonly JournalEntryView[], fromMs: number, toMs: number): JournalEntryView[] {
  return entries.filter((e) => e.at >= fromMs && e.at <= toMs);
}

/** Entries grouped by the week of the semester their event starts in, for markers on the weekly chart. */
export function entriesByWeek(
  entries: readonly JournalEntryView[],
  ctx: { timeZone: string; semesterStart: string | null },
): Map<number, JournalEntryView[]> {
  const out = new Map<number, JournalEntryView[]>();
  if (!ctx.semesterStart) return out;
  for (const e of entries) {
    const week = weekOfSemester(e.day, ctx.semesterStart);
    out.set(week, [...(out.get(week) ?? []), e]);
  }
  return out;
}

/**
 * Entries whose event starts on the same calendar day, for one marker on a time axis. `at` is midday that day in
 * the student's time zone, so the marker sits on the event's day, not on the day it was written.
 */
export function groupByDay(
  entries: readonly JournalEntryView[],
  timeZone: string,
): { day: string; at: number; entries: JournalEntryView[] }[] {
  const days = new Map<string, JournalEntryView[]>();
  for (const e of [...entries].sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at)) {
    days.set(e.day, [...(days.get(e.day) ?? []), e]);
  }
  return [...days].map(([day, list]) => ({ day, at: instantInTz(day, "12:00", timeZone).getTime(), entries: list }));
}
