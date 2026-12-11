/**
 * The second pass of the Advisor's search. The first pass (keyword plus meaning) gathers about 24 candidate passages.
 * A cheap model reads a short window of each and picks the ones that actually help answer the question, best first.
 * The Gemini call is passed in, so tests need no network. Anything odd in the reply means "no opinion", and the first
 * pass's order stands (see hybridSearch).
 */

import { z } from "zod";
import { courseCodeTerms, searchWords } from "@/shared/knowledge/chunk";
import type { Reranker } from "@/shared/knowledge/store";

export const RERANK_SCHEMA = z.object({ best: z.array(z.number().int()) });

/** Characters of each passage the model reads: the stretch that mentions the question's words most. */
export const PREVIEW_CHARS = 900;

export type RerankCall = (system: string, userText: string) => Promise<string | null>;

const RERANK_SYSTEM =
  'You choose search results for a student advising assistant. Given a question and numbered passages, list the numbers of the passages that help answer it, most useful first. Prefer passages that state the exact rule, requirement, course or date asked about; leave out passages about other programs, courses or topics. Reply as JSON: {"best": [numbers]}.';

/**
 * The window of `text` that best matches the question: the `max`-character stretch holding the most question words
 * (course codes count triple), so a rule near the end of a long passage is still seen. Short text comes back whole.
 */
export function previewFor(text: string, question: string, max = PREVIEW_CHARS): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const lower = flat.toLowerCase();
  const terms = [
    ...courseCodeTerms(question).map((t) => ({ t, w: 3 })),
    ...searchWords(question).map((t) => ({ t, w: 1 })),
  ];
  const hits: { at: number; w: number }[] = [];
  for (const { t, w } of terms)
    for (let i = lower.indexOf(t); i >= 0; i = lower.indexOf(t, i + 1)) hits.push({ at: i, w });
  let best = 0;
  let bestScore = -1;
  for (let start = 0; start < flat.length; start += 150) {
    const score = hits.reduce((s, h) => (h.at >= start && h.at < start + max ? s + h.w : s), 0);
    if (score > bestScore) [best, bestScore] = [start, score];
  }
  const start = Math.min(best, flat.length - max);
  return `${start > 0 ? "…" : ""}${flat.slice(start, start + max)}${start + max < flat.length ? "…" : ""}`;
}

/** The ids the model picked, in its order, from a raw JSON reply; [] for anything unusable. */
export function parseRerank(raw: string | null, candidates: readonly { id: string }[]): string[] {
  if (!raw) return [];
  try {
    const parsed = RERANK_SCHEMA.safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data.best.filter((n) => n >= 1 && n <= candidates.length).map((n) => candidates[n - 1].id);
  } catch {
    return [];
  }
}

/** A Reranker for hybridSearch that asks `call` (one cheap model request). */
export function makeReranker(call: RerankCall): Reranker {
  return async (query, candidates, want) => {
    const list = candidates.map((c, i) => `[${i + 1}] ${c.title}\n${previewFor(c.text, query)}`).join("\n\n");
    const raw = await call(RERANK_SYSTEM, `Question: ${query}\n\nPick up to ${want}.\n\nPassages:\n${list}`);
    return parseRerank(raw, candidates);
  };
}
