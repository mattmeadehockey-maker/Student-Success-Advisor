/**
 * What to search the index with for a question. A full question is searched as it is. A short follow-up ("what about
 * the final?", "and for ACC?") means little alone, so a cheap model rewrites it into a question that stands on its own,
 * using the last few messages. If that fails, the follow-up is searched together with the question before it (the old
 * behaviour). The Gemini call is passed in, so tests need no network.
 */

import { z } from "zod";
import { forModel } from "./prompt";

/** Questions shorter than this (in words) are treated as follow-ups. */
export const FOLLOW_UP_WORDS = 8;

export const REWRITE_SCHEMA = z.object({ query: z.string() });

export type Rewrite = (system: string, userText: string) => Promise<string | null>;

const REWRITE_SYSTEM =
  'Rewrite the student\'s latest message as one search query that makes sense on its own, using the conversation to fill in what it refers to (course codes, assignment names, policies). Keep it under 25 words. Do not answer it. Reply as JSON: {"query": "..."}.';

export async function searchQueryFor(
  question: string,
  history: readonly { role: "user" | "assistant"; content: string }[],
  rewrite: Rewrite | null,
): Promise<string> {
  const words = question.trim().split(/\s+/).length;
  if (words >= FOLLOW_UP_WORDS || history.length === 0) return question;
  const lastAsked = [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const fallback = `${question} ${lastAsked}`.trim();
  if (!rewrite) return fallback;
  const recent = history
    .slice(-4)
    .map(
      (m) =>
        `${m.role === "user" ? "Student" : "Advisor"}: ${(m.role === "assistant" ? forModel(m.content) : m.content).slice(0, 600)}`,
    )
    .join("\n");
  try {
    const out = await rewrite(REWRITE_SYSTEM, `Conversation:\n${recent}\n\nLatest message: ${question}`);
    const parsed = out ? REWRITE_SCHEMA.safeParse(JSON.parse(out)) : null;
    const query = parsed?.success ? parsed.data.query.trim() : "";
    return query ? `${query} ${question}`.slice(0, 400) : fallback;
  } catch {
    return fallback;
  }
}
