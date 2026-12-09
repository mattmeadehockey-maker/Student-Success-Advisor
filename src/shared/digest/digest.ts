/**
 * What goes in the weekly digest email, worked out from a student's courses. Pure: the caller passes the data and a
 * clock. Three things, in the app's calm voice: what is due in the coming week, scores posted since the last digest
 * (and how each course moved), and any course whose letter changed.
 */

export interface DigestCourse {
  id: string;
  code: string;
  /** Current grade on graded work, or null before anything counts. */
  percent: number | null;
  letter: string | null;
  assignments: {
    title: string;
    dueAt: Date | null;
    status: string;
    score: number | null;
    pointsPossible: number;
    gradedAt: Date | null;
    isExtraCredit: boolean;
  }[];
}

export type DigestSnapshot = Record<string, { percent: number | null; letter: string | null }>;

export interface DigestInput {
  now: Date;
  timeZone: string;
  courses: DigestCourse[];
  /** When the last digest went out, or null for the first one. */
  since: Date | null;
  /** Each course as it stood at the last digest, or null for the first one. */
  before: DigestSnapshot | null;
}

export interface Digest {
  due: { course: string; title: string; when: string }[];
  posted: { course: string; title: string; score: number; outOf: number }[];
  moves: { course: string; from: number | null; to: number; letter: string | null; letterChanged: boolean }[];
  /** True when there is nothing worth an email. */
  empty: boolean;
}

const DAY = 24 * 60 * 60_000;
const MAX_LINES = 12;

const whenLabel = (d: Date, timeZone: string) =>
  d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone });

export function buildDigest(input: DigestInput): Digest {
  const { now, timeZone, courses, before } = input;
  const since = input.since ?? new Date(now.getTime() - 7 * DAY);

  const due: (Digest["due"][number] & { at: number })[] = [];
  const posted: Digest["posted"] = [];
  for (const c of courses) {
    for (const a of c.assignments) {
      if (
        a.dueAt &&
        (a.status === "upcoming" || a.status === "missing") &&
        !a.isExtraCredit &&
        a.dueAt.getTime() >= now.getTime() &&
        a.dueAt.getTime() < now.getTime() + 7 * DAY
      )
        due.push({ course: c.code, title: a.title, when: whenLabel(a.dueAt, timeZone), at: a.dueAt.getTime() });
      if (a.score !== null && a.gradedAt && a.gradedAt > since && a.gradedAt <= now)
        posted.push({ course: c.code, title: a.title, score: a.score, outOf: a.pointsPossible });
    }
  }
  due.sort((x, y) => x.at - y.at);

  const moves: Digest["moves"] = [];
  if (before) {
    for (const c of courses) {
      const was = before[c.id];
      if (c.percent === null || !was) continue;
      const changed = was.letter !== c.letter;
      if (changed || (was.percent !== null && Math.abs(c.percent - was.percent) >= 0.5))
        moves.push({ course: c.code, from: was.percent, to: c.percent, letter: c.letter, letterChanged: changed });
    }
  }

  const out: Digest = {
    due: due.slice(0, MAX_LINES).map(({ course, title, when }) => ({ course, title, when })),
    posted: posted.slice(0, MAX_LINES),
    moves,
    empty: due.length === 0 && posted.length === 0 && moves.length === 0,
  };
  return out;
}

/** The courses as they stand now, saved with the digest so the next one can show the change. */
export function snapshotOf(courses: DigestCourse[]): DigestSnapshot {
  return Object.fromEntries(courses.map((c) => [c.id, { percent: c.percent, letter: c.letter }]));
}

/** Whether it is the hour to send: Sunday, 6 to 8 pm, where the student is. */
export function isDigestHour(now: Date, timeZone: string): boolean {
  const parts = new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", hourCycle: "h23", timeZone })
    .formatToParts(now)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  const hour = Number(parts.hour);
  return parts.weekday === "Sun" && hour >= 18 && hour < 20;
}
