/**
 * Which category an assignment belongs in, judged from its title and the name
 * of the group it sits in on Canvas.
 *
 * Used when a syllabus (which decides the categories and weights) meets work
 * that Canvas already listed under its own groups: "Homework: Trees" in
 * Canvas's "Homework" group belongs in the syllabus's "Homework Assignments".
 * Pure, so the review screen and the Canvas sync can share it.
 */

import { normalizeTitle } from "@/shared/lib/text";

/** Words that say little about which category something is in. */
const FILLER = new Set(["a", "an", "and", "the", "of", "for", "in", "on", "to", "assignment", "assignments"]);

/** Plural to singular, well enough to match "Quizzes" with "Quiz 3" and "Exams" with "Exam". */
function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.endsWith("zzes")) return w.slice(0, -3);
  if (/(sses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (/(ss|us|is)$/.test(w)) return w;
  return w.endsWith("s") ? w.slice(0, -1) : w;
}

/** Every word, filler included: all a bare "Assignments" category has to go on. */
function rawWords(s: string): string[] {
  return normalizeTitle(s).split(" ").filter(Boolean).map(singular);
}

function words(s: string): string[] {
  return rawWords(s).filter((w) => !FILLER.has(w));
}

/** Practice material mentions the real thing without being part of it. */
const PRACTICE = new Set(["practice", "sample", "review", "prep", "mock"]);

const sameSet = (a: string[], b: string[]) => a.length > 0 && a.length === b.length && a.every((w) => b.includes(w));
const within = (small: string[], big: string[]) => small.length > 0 && small.every((w) => big.includes(w));

/** How well one category fits; 0 means it doesn't. More specific names score higher. */
function fit(
  title: string[],
  group: string[],
  category: string[],
  raw: { title: string[]; group: string[]; category: string[] },
): number {
  if (category.length === 0) {
    // A bare "Assignments" category: the same-named Canvas group, or a numbered "Assignment #4".
    if (sameSet(raw.group, raw.category)) return 50;
    if (within(raw.category, raw.title) && raw.title.some((w) => /^\d+$/.test(w))) return 40;
    return 0;
  }
  if (sameSet(title, category)) return 100 + category.length;
  if (within(category, title) && !title.some((w) => PRACTICE.has(w))) return 60 + category.length;
  if (sameSet(group, category)) return 50;
  if (within(group, category) || within(category, group)) return 30;
  return 0;
}

/**
 * The id of the best-fitting category, or null when nothing fits or two fit
 * equally well (better to leave it than to guess).
 */
export function suggestCategory(
  title: string,
  canvasGroupName: string | null,
  categories: readonly { id: string; name: string }[],
): string | null {
  const t = words(title);
  const g = canvasGroupName ? words(canvasGroupName) : [];
  const rawT = rawWords(title);
  const rawG = canvasGroupName ? rawWords(canvasGroupName) : [];
  let best: { id: string; score: number } | null = null;
  let tied = false;
  for (const c of categories) {
    const score = fit(t, g, words(c.name), {
      title: rawT,
      group: rawG,
      category: rawWords(c.name),
    });
    if (score === 0) continue;
    if (!best || score > best.score) {
      best = { id: c.id, score };
      tied = false;
    } else if (score === best.score) tied = true;
  }
  return best && !tied ? best.id : null;
}

/** "Assignment #8", "Exam 2", "Quiz 3": a kind of work plus its number. */
const NUMBERED =
  /\b(assignment|exam|midterm|quiz|project|lab|homework|hw|case|problem set|pset|test)s?\s*#?\s*(\d+)\b/i;

function numbered(title: string): string | null {
  const m = NUMBERED.exec(title);
  return m ? `${m[1].toLowerCase()}#${Number(m[2])}` : null;
}

/**
 * Whether a syllabus line and a Canvas assignment are the same piece of work, so the syllabus
 * doesn't add it twice: the same kind and number ("Assignment 8" and "Assignment #8 - Teachable
 * Machine Reflection"), or every word of the syllabus title appears in the other.
 */
export function sameWork(syllabusTitle: string, otherTitle: string): boolean {
  const a = numbered(syllabusTitle);
  const b = numbered(otherTitle);
  if (a && b) return a === b;
  const x = words(syllabusTitle);
  const y = words(otherTitle);
  return within(x, y) || within(y, x) || isAcronymOf(x, y) || isAcronymOf(y, x);
}

/** "IPR" for "Investor Process Review": one short word that is the initials of the other title's words. */
function isAcronymOf(short: string[], long: string[]): boolean {
  if (short.length !== 1 || long.length < 2) return false;
  return long.map((w) => w[0]).join("") === short[0];
}

/**
 * Whether two category names are the same category written differently: "Investor Process Review"
 * and "Investor Process Review (IPR)", "Cases" and "Case Studies". A difference of a number
 * ("Exam" and "Exam 1") means different categories.
 */
export function sameCategory(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (sameSet(x, y)) return true;
  const [small, big] = x.length <= y.length ? [x, y] : [y, x];
  if (!within(small, big)) return false;
  const extra = big.filter((w) => !small.includes(w));
  return extra.every((w) => !/\d/.test(w));
}
