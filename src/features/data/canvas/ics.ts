/**
 * Canvas calendar feed (.ics) reader.
 *
 * The feed lists assignment due dates and calendar events for every course,
 * with no scores or points. Each assignment event carries its Canvas ids in
 * the URL (…?include_contexts=course_123…#assignment_456) and UID
 * (event-assignment-456); the course name is in brackets at the end of the
 * summary ("Quiz 3 [CHEM-201-01]").
 *
 * Feeds from other course sites (Moodle, Blackboard, Brightspace, Google…) have no Canvas ids, so with
 * `generic: true` the course comes from a bracket or parenthesis in the summary, the CATEGORIES line
 * (Moodle's course name) or a "Course:" line in the description, and an item counts as an assignment when
 * its wording says it is due. Those get synthetic ids ("feed:…", "uid:…") that fit the same columns.
 *
 * The feed URL contains a private token, so it is never logged or shown.
 */

import { instantInTz, isValidYmd } from "@/shared/lib/dates";
import { allowLocalHttp, assertPublicHost, isLocalDevHost } from "./outbound";
import { CanvasError } from "@/features/data/canvas/errors";

export type IcsStart = { kind: "date"; ymd: string } | { kind: "instant"; at: Date };

export interface IcsEvent {
  uid: string;
  kind: "assignment" | "event";
  /** Summary without the trailing "[course]". */
  title: string;
  /** The bracketed course label, e.g. "CHEM-201-01". */
  contextLabel: string | null;
  canvasCourseId: string | null;
  canvasAssignmentId: string | null;
  start: IcsStart;
}

/** RFC 5545 unfolding: a line starting with space/tab continues the previous one. */
function unfold(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
}

function unescapeText(v: string): string {
  return v.replace(/\\n/gi, "\n").replace(/\\([,;\\])/g, "$1");
}

interface Prop {
  params: Record<string, string>;
  value: string;
}

function parseLine(line: string): [string, Prop] | null {
  const colon = line.indexOf(":");
  if (colon < 0) return null;
  const [name, ...paramParts] = line.slice(0, colon).split(";");
  const params: Record<string, string> = {};
  for (const p of paramParts) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return [name.toUpperCase(), { params, value: line.slice(colon + 1) }];
}

export function parseIcsDate(prop: Prop, defaultTz: string): IcsStart | null {
  const v = prop.value.trim();
  const date = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (date || prop.params.VALUE === "DATE") {
    const m = date ?? v.match(/^(\d{4})(\d{2})(\d{2})/);
    if (!m) return null;
    const ymd = `${m[1]}-${m[2]}-${m[3]}`;
    return isValidYmd(ymd) ? { kind: "date", ymd } : null;
  }
  const dt = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!dt) return null;
  const [, y, mo, d, h, mi, s, z] = dt;
  if (z) return { kind: "instant", at: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) };
  const ymd = `${y}-${mo}-${d}`;
  if (!isValidYmd(ymd)) return null;
  const tz = prop.params.TZID ?? defaultTz;
  try {
    return { kind: "instant", at: instantInTz(ymd, `${h}:${mi}`, tz) };
  } catch {
    return { kind: "instant", at: instantInTz(ymd, `${h}:${mi}`, defaultTz) };
  }
}

/** Parses a feed. Events without a usable start date are skipped. */
export function parseIcs(text: string, defaultTz: string, opts: { generic?: boolean } = {}): IcsEvent[] {
  const events: IcsEvent[] = [];
  let current: Map<string, Prop> | null = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") {
      current = new Map();
      continue;
    }
    if (line === "END:VEVENT") {
      if (current) {
        const e = toEvent(current, defaultTz, !!opts.generic);
        if (e) events.push(e);
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const parsed = parseLine(line);
    if (parsed && !current.has(parsed[0])) current.set(parsed[0], parsed[1]);
  }
  return events;
}

/** Wording that marks a calendar item as graded work that is due (not a class meeting or holiday). */
const DUE_WORDS =
  /\b(due|deadline|submit|submission|assignment|homework|quiz|exam|midterm|final|project|paper|lab|essay|test|report)\b/i;
/** Moodle posts a separate "opens" item for work; only the due/closing one is a deadline. */
const OPENS = /\b(opens?|open)\s*$/i;

/** Lowercase, hyphenated, capped: "Intro to Bio (BIO 101)" -> "intro-to-bio-bio-101". */
export function feedCourseKey(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `feed:${slug || "calendar"}`;
}

/** The course label of a non-Canvas event, in order of trust, or null. */
function genericCourseLabel(summary: string, props: Map<string, Prop>): { label: string | null; title: string } {
  const bracket = summary.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (bracket) return { label: bracket[2].trim(), title: bracket[1] };
  const paren = summary.match(/^(.*?)\s*\(([^()]{2,60})\)\s*$/);
  if (paren && /[A-Za-z]/.test(paren[2]) && /\d/.test(paren[2])) return { label: paren[2].trim(), title: paren[1] };
  const category = unescapeText(props.get("CATEGORIES")?.value ?? "")
    .split(",")[0]
    ?.trim();
  if (category) return { label: category, title: summary };
  const description = unescapeText(props.get("DESCRIPTION")?.value ?? "");
  const named = description.match(/^\s*(?:course|class)\s*:\s*(.+)$/im);
  if (named) return { label: named[1].trim().slice(0, 80), title: summary };
  return { label: null, title: summary };
}

/** "Essay 2 is due" -> "Essay 2"; "Quiz closes" -> "Quiz". */
function cleanTitle(title: string): string {
  return title
    .replace(/\s+(is\s+due|due|closes?|deadline)\s*$/i, "")
    .replace(/\s*[-–:]\s*(due|deadline)\s*$/i, "")
    .trim();
}

function toGenericEvent(props: Map<string, Prop>, uid: string, start: IcsStart, summary: string): IcsEvent {
  const { label, title } = genericCourseLabel(summary, props);
  const description = unescapeText(props.get("DESCRIPTION")?.value ?? "");
  const isDue = (DUE_WORDS.test(summary) || /\bis due\b/i.test(description)) && !OPENS.test(summary);
  return {
    uid,
    kind: isDue ? "assignment" : "event",
    title: cleanTitle(title) || "(untitled)",
    contextLabel: label ?? "Calendar",
    canvasCourseId: feedCourseKey(label ?? "calendar"),
    canvasAssignmentId: isDue ? `uid:${uid.slice(0, 200)}` : null,
    start,
  };
}

function toEvent(props: Map<string, Prop>, defaultTz: string, generic = false): IcsEvent | null {
  const uid = props.get("UID")?.value.trim();
  const dtstart = props.get("DTSTART");
  if (!uid || !dtstart) return null;
  const start = parseIcsDate(dtstart, defaultTz);
  if (!start) return null;
  if (generic) return toGenericEvent(props, uid, start, unescapeText(props.get("SUMMARY")?.value ?? "").trim());

  const summary = unescapeText(props.get("SUMMARY")?.value ?? "").trim();
  const bracket = summary.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  const url = props.get("URL")?.value ?? "";
  const assignmentFromUid = uid.match(/^event-assignment-(?:override-)?(\d+)$/)?.[1];
  const assignmentFromUrl = url.match(/#assignment_(\d+)/)?.[1];
  const canvasAssignmentId = assignmentFromUid ?? assignmentFromUrl ?? null;

  return {
    uid,
    kind: canvasAssignmentId ? "assignment" : "event",
    title: (bracket ? bracket[1] : summary) || "(untitled)",
    contextLabel: bracket ? bracket[2].trim() : null,
    canvasCourseId: url.match(/include_contexts=course_(\d+)/)?.[1] ?? url.match(/\/courses\/(\d+)/)?.[1] ?? null,
    canvasAssignmentId,
    start,
  };
}

const MAX_FEED_BYTES = 5 * 1024 * 1024;

/** Fetches the feed. Errors never include the URL (it contains a private token). */
export async function fetchIcsFeed(feedUrl: string, fetchImpl?: typeof fetch, siteName = "Canvas"): Promise<string> {
  let url: URL;
  try {
    url = new URL(feedUrl.replace(/^webcal:/i, "https:"));
  } catch {
    throw new CanvasError("The calendar feed link isn't a valid link.");
  }
  const local = allowLocalHttp() && isLocalDevHost(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:")) {
    throw new CanvasError("The calendar feed link must start with https://.");
  }
  if (!fetchImpl) await assertPublicHost(url.hostname); // tests pass their own fetch and skip the lookup
  let res: Response;
  try {
    // A redirect could point the server at another address; Canvas feeds don't redirect.
    res = await (fetchImpl ?? fetch)(url, {
      headers: { Accept: "text/calendar" },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new CanvasError(
      `Couldn't download the calendar feed${siteName === "Canvas" ? " from Canvas" : ""}. Check your connection.`,
    );
  }
  if (!res.ok) {
    throw new CanvasError(
      res.status === 404 || res.status === 401
        ? `The calendar feed URL wasn't accepted. Copy it again from ${siteName} (${
            siteName === "Canvas" ? "Calendar → Calendar Feed" : "its calendar export / subscribe page"
          }).`
        : `The calendar feed returned an error (${res.status}).`,
      res.status,
    );
  }
  const text = await res.text();
  if (text.length > MAX_FEED_BYTES) throw new CanvasError("The calendar feed is unexpectedly large.");
  if (!text.includes("BEGIN:VCALENDAR"))
    throw new CanvasError(
      `That link didn't return a calendar feed. Copy the calendar feed link from ${siteName} again.`,
    );
  return text;
}
