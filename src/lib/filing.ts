/**
 * Which category an assignment belongs in, judged from its title and the name
 * of the group it sits in on Canvas.
 *
 * Used when a syllabus (which decides the categories and weights) meets work
 * that Canvas already listed under its own groups: "Homework: Trees" in
 * Canvas's "Homework" group belongs in the syllabus's "Homework Assignments".
 * Pure, so the review screen and the Canvas sync can share it.
 */

import { normalizeTitle } from "@/lib/text";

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

function words(s: string): string[] {
  return normalizeTitle(s)
    .split(" ")
    .filter(Boolean)
    .map(singular)
    .filter((w) => !FILLER.has(w));
}

/** Practice material mentions the real thing without being part of it. */
const PRACTICE = new Set(["practice", "sample", "review", "prep", "mock"]);

const sameSet = (a: string[], b: string[]) => a.length > 0 && a.length === b.length && a.every((w) => b.includes(w));
const within = (small: string[], big: string[]) => small.length > 0 && small.every((w) => big.includes(w));

/** How well one category fits; 0 means it doesn't. More specific names score higher. */
function fit(title: string[], group: string[], category: string[]): number {
  if (category.length === 0) return 0;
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
  let best: { id: string; score: number } | null = null;
  let tied = false;
  for (const c of categories) {
    const score = fit(t, g, words(c.name));
    if (score === 0) continue;
    if (!best || score > best.score) {
      best = { id: c.id, score };
      tied = false;
    } else if (score === best.score) tied = true;
  }
  return best && !tied ? best.id : null;
}
