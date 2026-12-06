/**
 * Term names and course codes, normalized so a transcript's "Fall 2024" and "ACC 1000" can be matched to the
 * app's own semesters and courses. Matching never uses a display name.
 */

const SEASONS: Record<string, { name: string; order: number }> = {
  winter: { name: "winter", order: 0 },
  spring: { name: "spring", order: 1 },
  summer: { name: "summer", order: 2 },
  fall: { name: "fall", order: 3 },
  autumn: { name: "fall", order: 3 },
};

export interface TermKey {
  /** "2024-fall". */
  key: string;
  /** Oldest first: year * 10 + season order. */
  sort: number;
}

/** Reads a season and a four-digit year out of text like "Fall 2024", "2024 Fall" or "Spring Semester 2025". */
export function termKeyOf(name: string | null | undefined): TermKey | null {
  const text = (name ?? "").toLowerCase();
  const season = /\b(winter|spring|summer|fall|autumn)\b/.exec(text)?.[1];
  const year = /\b(19|20)\d{2}\b/.exec(text)?.[0];
  if (!season || !year) return null;
  const s = SEASONS[season];
  return { key: `${year}-${s.name}`, sort: Number(year) * 10 + s.order };
}

/** "FIN 3520", "fin3520" and "FIN-3520" all become "FIN3520". */
export function normalizeCode(code: string | null | undefined): string {
  return (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with", "vs"]);
const ROMAN = /^(I|II|III|IV|V|VI|VII|VIII|IX|X)$/;

/** Transcripts print titles in capitals; "INTRO TO ACCOUNTING" becomes "Intro to Accounting". Mixed case is left alone. */
export function titleCase(title: string): string {
  const t = title.trim().replace(/\s+/g, " ");
  if (t !== t.toUpperCase()) return t;
  return t
    .split(" ")
    .map((w, i) => {
      if (ROMAN.test(w) || /\d/.test(w)) return w;
      const lower = w.toLowerCase();
      if (i > 0 && SMALL.has(lower)) return lower;
      return lower.replace(/(^|[-/(&])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
    })
    .join(" ");
}

/**
 * Removes anything that looks like a student ID or a date from a line before it is stored. The transcript's
 * header carries both; the app keeps neither.
 */
export function scrubPersonal(text: string): string {
  return text
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, "")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, "")
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}\b/gi, "")
    .replace(/\b\d{6,}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
