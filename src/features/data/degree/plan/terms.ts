/**
 * Term names like "Fall 2026" and "Spring 2027": parsing, ordering and the list of terms to plan. The plan covers
 * fall and spring terms only; summer courses on the report still count, they just aren't planned.
 */

export type Season = "Spring" | "Summer" | "Fall";
const ORDER: Record<Season, number> = { Spring: 0, Summer: 1, Fall: 2 };

export interface Term {
  season: Season;
  year: number;
}

export function parseTerm(s: string | null | undefined): Term | null {
  const m = s?.trim().match(/^(spring|summer|fall)\s+(\d{4})$/i);
  if (!m) return null;
  const season = (m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()) as Season;
  return { season, year: Number(m[2]) };
}

export const termName = (t: Term) => `${t.season} ${t.year}`;

/** A number that sorts terms in calendar order. */
export const termKey = (t: Term) => t.year * 3 + ORDER[t.season];

/** The next fall or spring term after `t`. */
export function nextMainTerm(t: Term): Term {
  return t.season === "Fall" ? { season: "Spring", year: t.year + 1 } : { season: "Fall", year: t.year };
}

/** Fall and spring terms from `from` through `to`, inclusive (empty when `to` is earlier). At most 16. */
export function mainTermsBetween(from: Term, to: Term): Term[] {
  const out: Term[] = [];
  let t: Term = from.season === "Summer" ? nextMainTerm(from) : from;
  while (termKey(t) <= termKey(to) && out.length < 16) {
    out.push(t);
    t = nextMainTerm(t);
  }
  return out;
}

/**
 * The first term a plan can still add courses to: the coming fall while it hasn't started (January to August), else
 * the coming spring. The term under way is left out; its courses are registered and already counted.
 */
export function firstPlannableTerm(now: Date): Term {
  return now.getMonth() <= 7
    ? { season: "Fall", year: now.getFullYear() }
    : { season: "Spring", year: now.getFullYear() + 1 };
}

/** Graduation terms to offer: from the last registered term (or the first plannable one) through five years on. */
export function gradTermOptions(registeredTerms: readonly string[], now: Date): string[] {
  const first = firstPlannableTerm(now);
  const latest = registeredTerms
    .map(parseTerm)
    .filter((t): t is Term => t !== null && t.season !== "Summer")
    .reduce<Term>((a, b) => (termKey(b) > termKey(a) ? b : a), first);
  return mainTermsBetween(latest, { season: "Spring", year: latest.year + 5 }).map(termName);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The fall or spring term a student's "expected graduation" means: "Spring 2028", "May 2028" (spring), "Dec 2027"
 * (fall), or a bare "2028" or "Class of 2028" (spring of that year). Null when it can't tell.
 */
export function gradTermFromProfile(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = parseTerm(s);
  if (t) return t.season === "Summer" ? null : termName(t);
  const text = s.trim().toLowerCase();
  const year = text.match(/\b(20\d{2})\b/)?.[1];
  if (!year) return null;
  const month = MONTHS.findIndex((m) => new RegExp(`\\b${m}`).test(text));
  if (month === -1) return /^(class of\s+)?20\d{2}$/.test(text) ? `Spring ${year}` : null;
  if (month <= 5) return `Spring ${year}`;
  if (month >= 7) return `Fall ${year}`;
  return null;
}

/** A sensible graduation term: enough full terms after the last registered one to cover the credits left. */
export function suggestGradTerm(
  registeredTerms: readonly string[],
  creditsLeft: number,
  creditsPerTerm: number,
  now: Date,
): string {
  const options = gradTermOptions(registeredTerms, now);
  const extra = Math.max(0, Math.ceil(creditsLeft / Math.max(1, creditsPerTerm)));
  return options[Math.min(extra, options.length - 1)];
}
