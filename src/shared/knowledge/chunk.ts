/** Splitting text into passages and making search words. Pure. */

import { createHash } from "node:crypto";

export const hashText = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);

const words = (s: string) => s.split(/\s+/).filter(Boolean);

/** Text cut into runs of at most `maxWords` words (the last resort for one very long line). */
function cutWords(text: string, maxWords: number): string[] {
  const w = words(text);
  if (w.length <= maxWords) return [text.trim()];
  const parts: string[] = [];
  for (let i = 0; i < w.length; i += maxWords) parts.push(w.slice(i, i + maxWords).join(" "));
  return parts;
}

/**
 * Splits long text into passages of about `maxWords` words, breaking at paragraph ends (blank lines) where it can and
 * carrying the last `overlap` words into the next passage so a sentence on a boundary is still found whole.
 * Short text comes back as one passage.
 */
export function splitText(text: string, maxWords = 350, overlap = 40): string[] {
  const clean = text
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
  if (!clean) return [];
  if (words(clean).length <= maxWords) return [clean];

  const paragraphs = clean.split(/\n{2,}/).flatMap((p) => {
    const w = words(p);
    if (w.length <= maxWords) return [p.trim()];
    // One huge paragraph: cut it at line breaks where it has them (a list of rules keeps each line whole), and only
    // a single line longer than maxWords into runs of words.
    const lines = p.split("\n").filter((l) => l.trim());
    if (lines.length > 1) return lines.flatMap((l) => cutWords(l, maxWords));
    return cutWords(p, maxWords);
  });

  const out: string[] = [];
  let current: string[] = [];
  const count = () => current.reduce((n, p) => n + words(p).length, 0);
  for (const p of paragraphs) {
    if (current.length && count() + words(p).length > maxWords) {
      out.push(current.join("\n\n"));
      const tail = words(current.join(" ")).slice(-overlap).join(" ");
      current = tail ? [tail] : [];
    }
    current.push(p);
  }
  if (current.length) out.push(current.join("\n\n"));
  return out;
}

const STOP = new Set(
  (
    "a an and are as at be but by can do does did for from had has have how i if in into is it its me my of on or our " +
    "so than that the their them then there these they this to was we were what when where which who why will with " +
    "would you your about any some very just also not no yes much many more most should could"
  ).split(" "),
);

/**
 * Course codes in a question ("LAW 3560", "law3560", "FIN-4510"), lower-case, as both spellings the search index can
 * hold: one joined word ("law3560") and the two-word phrase ("law 3560"). Catalogs write codes one way, transcripts
 * and syllabi the other, so a search has to try both.
 */
export function courseCodeTerms(query: string): string[] {
  const out = new Set<string>();
  for (const m of query.matchAll(/(?<![\p{L}\p{N}])(\p{L}{2,4})[\s-]?(\d{3,4})(?![\p{N}])/gu)) {
    const subject = m[1].toLowerCase();
    if (STOP.has(subject)) continue;
    out.add(`${subject}${m[2]}`);
    out.add(`${subject} ${m[2]}`);
  }
  return [...out];
}

/** The words worth searching for in a question: lower-case, no filler, no duplicates, at most `max`. */
export function searchWords(query: string, max = 12): string[] {
  const seen = new Set<string>();
  for (const w of query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (w.length < 2 || STOP.has(w)) continue;
    seen.add(w);
    if (seen.size >= max) break;
  }
  return [...seen];
}
