/**
 * Layer 3, writing: Claude rewords the engine's template sentences so they read naturally. It never decides
 * what to recommend, when, or which numbers back it. It receives only structured facts (no journal notes, no
 * ids), and every sentence it returns is checked before it is used:
 *
 * - every number in it must already be in that card's evidence or its template sentences;
 * - no new number words, no health or medical advice, no links or formatting;
 * - short (the prompt asks for about 25 words; more than 40 is rejected).
 *
 * A card that fails any check keeps its template sentence. If the call fails, every card does. The client is
 * passed in so tests can stub it; the server wiring is in ./service.
 */

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { confidenceText } from "@/shared/stats/confidence";
import { describeApiError, type MessagesClient } from "@/features/courses/syllabus/extract";
import { chipLabel } from "./labels";
import type { Candidate } from "./types";

export const WRITER_MAX_TOKENS = 4_000;
/** About 25 words are asked for; longer than this is thrown away. */
export const WRITER_MAX_WORDS = 40;

export const PlanWritingSchema = z.object({
  focus: z.string().describe("The focus of the week, one short sentence, starting with 'This week,'."),
  cards: z.array(
    z.object({
      ref: z.string().describe("The card's ref, exactly as given."),
      action: z.string().describe("What the student should do, second person, about 25 words."),
      why: z.string().describe("Why, using only the given numbers, about 25 words."),
    }),
  ),
});
export type PlanWriting = z.infer<typeof PlanWritingSchema>;

export class PlanWriterError extends Error {}

export const SYSTEM_PROMPT = `You write short, supportive advice for a college student's weekly plan. A program has already decided what to recommend, when, and which numbers back it. You only reword it so it reads naturally.

Rules:
- Keep each recommendation's meaning, its date and every course code and assignment name from the draft.
- Write in the second person ("you"), warm and plain, like a helpful older student. About 25 words for "action" and about 25 for "why".
- Use only numbers that appear in "facts" or in the draft. Never add, change, round or compute a number. Don't spell numbers out as words.
- Never invent a cause, a promise or a guarantee. A pattern in the student's scores is not proof; "has tended to" is fine, "will" is not.
- No medical, health, mental-health or sleep advice, and no diagnosing. No links, lists or formatting.
- "focus" is one sentence, under 20 words, saying what to put first this week, based on the first card.
- Return every card exactly once, using its ref.`;

/** What is sent to Claude for one card: facts only. */
interface CardFacts {
  ref: string;
  recommendation: string;
  time_frame: Candidate["timeFrame"];
  course: string | null;
  date: string | null;
  draft_action: string;
  draft_why: string;
  facts: { label: string; value: number; unit: string }[];
  expected_payoff: string;
  data_strength: string;
}

export function buildFacts(cards: readonly Candidate[], today: string): CardFacts[] {
  return cards.map((c, i) => ({
    ref: `c${i + 1}`,
    recommendation: c.type,
    time_frame: c.timeFrame,
    course: c.code,
    date: chipLabel(c, today),
    draft_action: c.text,
    draft_why: c.why,
    facts: c.evidence.map((e) => ({ label: e.label, value: e.value, unit: e.unit })),
    expected_payoff: c.payoff.label,
    data_strength: c.early ? "Limited data" : c.sample > 0 ? confidenceText(c.sample) : "from the calendar",
  }));
}

export function buildUserText(cards: readonly Candidate[], today: string, focusDraft: string | null): string {
  return `Reword these recommendations. Today is ${today}.\nDraft focus of the week: ${focusDraft ?? "(none)"}\n\n${JSON.stringify(buildFacts(cards, today), null, 2)}`;
}

// ---------------------------------------------------------------------------
// Checks

const NUMBER = /\d+(?:\.\d+)?/g;
const NUMBER_WORDS =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|half|double|triple|twice)\b/i;
const MEDICAL =
  /\b(diagnos\w*|medicat\w*|prescri\w*|therap\w*|doctor|physician|psychiatr\w*|psycholog\w*|depress\w*|anxiety|disorder|adhd|insomnia|supplement\w*|dosage|nap|sleep\w*)\b/i;
const FORMATTING = /https?:|www\.|\*\*|`|\]\(|^\s*[-*#>]/m;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const numbersIn = (text: string) => (text.match(NUMBER) ?? []).map(Number);

/** The numbers a card's sentences may use: its evidence, plus whatever its template sentences and date chip already say. */
export function allowedNumbers(card: Candidate, today: string): Set<number> {
  return new Set([
    ...card.evidence.map((e) => e.value),
    ...numbersIn(card.text),
    ...numbersIn(card.why),
    ...numbersIn(card.payoff.label),
    ...numbersIn(chipLabel(card, today) ?? ""),
    // "Strong data · 41 grades" is part of what Claude is told, so the count may be mentioned.
    ...(card.sample > 0 ? [card.sample] : []),
  ]);
}

/** Null when the sentence is fine, or why it was rejected. */
export function rejectSentence(text: string, allowed: ReadonlySet<number>, draft: string): string | null {
  const t = text.trim();
  if (t.length === 0) return "empty";
  if (words(t) > WRITER_MAX_WORDS) return "too long";
  if (FORMATTING.test(t)) return "formatting";
  for (const n of numbersIn(t)) if (!allowed.has(n)) return `a number that is not in the evidence (${n})`;
  if (NUMBER_WORDS.test(t) && !NUMBER_WORDS.test(draft)) return "a number written as a word";
  if (MEDICAL.test(t) && !MEDICAL.test(draft)) return "health advice";
  return null;
}

export interface Written {
  action: string;
  why: string;
}

export interface WriterResult {
  /** Accepted rewrites by card key; a card not here keeps its template sentences. */
  cards: Map<string, Written>;
  /** The reworded focus sentence, or null to keep the template. */
  focus: string | null;
  /** Why each rejected card was rejected (for tests and logs; never contains the student's data beyond a reason). */
  rejected: { key: string; reason: string }[];
}

/** Checks what Claude returned against the cards it was given. Pure. */
export function checkWriting(
  cards: readonly Candidate[],
  focusDraft: string | null,
  writing: PlanWriting,
  today: string,
): WriterResult {
  const out = new Map<string, Written>();
  const rejected: { key: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const w of writing.cards) {
    const index = Number(/^c(\d+)$/.exec(w.ref.trim())?.[1]) - 1;
    const card = cards[index];
    if (!card || seen.has(card.key)) continue;
    seen.add(card.key);
    const allowed = allowedNumbers(card, today);
    const reason = rejectSentence(w.action, allowed, card.text) ?? rejectSentence(w.why, allowed, card.why);
    if (reason) rejected.push({ key: card.key, reason });
    else out.set(card.key, { action: w.action.trim(), why: w.why.trim() });
  }
  let focus: string | null = null;
  if (cards[0] && writing.focus.trim()) {
    const bad = rejectSentence(writing.focus, allowedNumbers(cards[0], today), focusDraft ?? "");
    if (!bad && words(writing.focus) <= 25) focus = writing.focus.trim();
    else rejected.push({ key: "focus", reason: bad ?? "too long" });
  }
  return { cards: out, focus, rejected };
}

function apiErrorMessage(error: unknown): string {
  if (error instanceof Anthropic.BadRequestError) return "Anthropic rejected the request to reword the plan.";
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "Rewording the plan timed out.";
  return describeApiError(error).replace("Reading the syllabus failed", "Rewording the plan failed");
}

/** Asks Claude to reword the cards. Throws PlanWriterError on any failure; the caller then keeps the templates. */
export async function writeCards(
  cards: readonly Candidate[],
  today: string,
  focusDraft: string | null,
  deps: { client: MessagesClient; model: string },
): Promise<WriterResult> {
  if (cards.length === 0) return { cards: new Map(), focus: null, rejected: [] };
  let response;
  try {
    response = await deps.client.messages.parse(
      {
        model: deps.model,
        max_tokens: WRITER_MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserText(cards, today, focusDraft) }],
        output_config: { format: zodOutputFormat(PlanWritingSchema) },
      },
      { timeout: 60_000 },
    );
  } catch (error) {
    throw new PlanWriterError(apiErrorMessage(error));
  }
  if (response.stop_reason === "refusal") throw new PlanWriterError("Claude declined to reword the plan.");
  if (response.stop_reason === "max_tokens" || !response.parsed_output)
    throw new PlanWriterError("Claude's reply couldn't be read. The template sentences are used instead.");
  return checkWriting(cards, focusDraft, response.parsed_output, today);
}
