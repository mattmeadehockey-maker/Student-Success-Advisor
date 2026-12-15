/**
 * Dates from a school's academic calendar (a library document of kind "calendar"): Gemini lists them once when the
 * document is added or read again, they are kept in `school_dates`, and the Advisor's fact sheet shows the ones coming
 * up for the student's school. The Gemini call is passed in, so tests need no network. No Next imports.
 */

import { and, asc, eq, gte, lte, or } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/shared/db/connection";
import { schoolDates, SCHOOL_DATE_KINDS } from "@/shared/db/schema";
import { isForAudience, type Audience } from "./store";

export type SchoolDateKind = (typeof SCHOOL_DATE_KINDS)[number];

export const SCHOOL_DATES_SCHEMA = z.object({
  dates: z.array(
    z.object({
      date: z.string().describe("YYYY-MM-DD"),
      endDate: z.string().nullable().describe("YYYY-MM-DD for a range, else null"),
      title: z.string(),
      kind: z.enum(SCHOOL_DATE_KINDS),
    }),
  ),
});

export interface SchoolDate {
  date: string;
  endDate: string | null;
  title: string;
  kind: SchoolDateKind;
}

/** Calendars are short; this keeps an oddly long page from costing much. */
const MAX_CALENDAR_CHARS = 60_000;

export const SCHOOL_DATES_SYSTEM =
  "You read a college's academic calendar and list every dated item a student would care about: term start and end, registration opening, add/drop and withdrawal deadlines, pass/fail deadlines, exam periods, breaks and holidays. Use the year the calendar states for each term; never invent a date that is not in the text. Give a range's first day as date and its last day as endDate. Keep titles short and as the calendar words them. kind is one of: term, registration, add-drop, withdraw, pass-fail, exams, break, holiday, other.";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** A real calendar day: "2027-02-30" parses (as 2 March), so it must also come back as itself. */
const realDay = (s: string) => {
  if (!YMD.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};

export type GenerateJson = (system: string, userText: string, schema: z.ZodType) => Promise<string | null>;

/** Asks Gemini for the calendar's dates; drops any it gives in a form that isn't a real day. */
export async function readSchoolDates(text: string, generate: GenerateJson): Promise<SchoolDate[]> {
  const out = await generate(SCHOOL_DATES_SYSTEM, text.slice(0, MAX_CALENDAR_CHARS), SCHOOL_DATES_SCHEMA);
  if (!out) return [];
  const parsed = SCHOOL_DATES_SCHEMA.safeParse(JSON.parse(out));
  if (!parsed.success) return [];
  const seen = new Set<string>();
  return parsed.data.dates
    .map((d) => ({
      date: d.date.trim(),
      endDate: d.endDate && realDay(d.endDate.trim()) && d.endDate.trim() > d.date.trim() ? d.endDate.trim() : null,
      title: d.title.trim().slice(0, 160),
      kind: d.kind,
    }))
    .filter((d) => realDay(d.date) && d.title)
    .filter((d) => {
      const key = `${d.date}|${d.title.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/** Replaces a calendar document's dates. */
export function replaceSchoolDates(
  db: Db,
  docId: string,
  tag: { school: string | null; institutionId: string | null },
  dates: SchoolDate[],
): void {
  db.transaction((tx) => {
    tx.delete(schoolDates).where(eq(schoolDates.docId, docId)).run();
    if (dates.length)
      tx.insert(schoolDates)
        .values(dates.map((d) => ({ ...d, docId, school: tag.school, institutionId: tag.institutionId })))
        .run();
  });
}

/**
 * The school dates still to come (or under way) within `days` of `today`, for the student's institution (and calendars
 * left for everyone), soonest first.
 */
export function upcomingSchoolDates(db: Db, aud: Audience, today: string, days = 75, limit = 12): SchoolDate[] {
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  const rows = db
    .select()
    .from(schoolDates)
    .where(and(lte(schoolDates.date, until), or(gte(schoolDates.date, today), gte(schoolDates.endDate, today))))
    .orderBy(asc(schoolDates.date))
    .all();
  return rows
    .filter((r) => isForAudience(r, aud))
    .slice(0, limit)
    .map((r) => ({ date: r.date, endDate: r.endDate, title: r.title, kind: r.kind }));
}
