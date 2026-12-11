/**
 * What Google charges for each Gemini model, in US dollars per million tokens (paid tier, Standard), so the Admin page
 * can turn token counts into money. Copied by hand from https://ai.google.dev/gemini-api/docs/pricing on 2026-12-10;
 * check it again when Google changes prices or the app starts using a new model. Thinking tokens are billed as output.
 */

export interface ModelPrice {
  /** Dollars per million prompt tokens (text; PDFs count at the same rate as images, close enough here). */
  input: number;
  /** Dollars per million output and thinking tokens. */
  output: number;
}

interface PriceStep extends ModelPrice {
  /** First day ("YYYY-MM-DD") this price applies; the earliest step has none. */
  from?: string;
}

/** Oldest step first. The 3.x Flash models' launch prices end on 31 December 2026. */
const PRICES: Record<string, PriceStep[]> = {
  "gemini-3.8-flash": [
    { input: 0.75, output: 3.75 },
    { from: "2027-01-01", input: 1.5, output: 7.5 },
  ],
  "gemini-3.6-flash": [
    { input: 0.75, output: 3.75 },
    { from: "2027-01-01", input: 1.5, output: 7.5 },
  ],
  "gemini-3.5-flash-lite": [{ input: 0.3, output: 2.5 }],
  "gemini-3.1-flash-lite": [{ input: 0.25, output: 1.5 }],
  "gemini-3-flash-preview": [{ input: 0.5, output: 3 }],
  "gemini-3.1-pro-preview": [{ input: 2, output: 12 }],
  "gemini-2.5-flash-lite": [{ input: 0.1, output: 0.4 }],
  "gemini-embedding-001": [{ input: 0.15, output: 0 }],
  "gemini-embedding-2": [{ input: 0.2, output: 0 }],
};

/**
 * A model the table doesn't know is priced like the dearest Flash model, so the meter errs high rather than showing
 * it as free.
 */
const UNKNOWN: ModelPrice = { input: 1.5, output: 7.5 };

export function priceFor(model: string, day: string): ModelPrice & { known: boolean } {
  const steps = PRICES[model];
  if (!steps) return { ...UNKNOWN, known: false };
  let price: ModelPrice = steps[0];
  for (const s of steps) if (!s.from || s.from <= day) price = s;
  return { input: price.input, output: price.output, known: true };
}

/** What a batch of tokens cost, in dollars. */
export function costUsd(
  model: string,
  day: string,
  t: { promptTokens: number; outputTokens: number; thinkingTokens: number },
): number {
  const p = priceFor(model, day);
  return (t.promptTokens * p.input + (t.outputTokens + t.thinkingTokens) * p.output) / 1_000_000;
}
