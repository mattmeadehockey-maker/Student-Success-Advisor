/**
 * Checks the numbers in an Advisor answer against what the model was given (the fact sheet, tool results, source
 * passages and the student's own words). A number that appears nowhere, and isn't an obvious one (a date, a course
 * code, a list number, a small count), gets a quiet "check this" mark. Pure: no Next imports.
 */

const MONTHS =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

/** Things that look like numbers but are labels: removed before looking for numbers. */
function withoutLabels(text: string): string {
  return (
    text
      // markers the screen hides
      .replace(/\[\[[^\]]*\]\]/g, " ")
      // links and citations like [1]
      .replace(/\[\d+\]/g, " ")
      // ISO dates, slash dates, clock times
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
      .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, " ")
      .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/gi, " ")
      .replace(/\b\d{1,2}\s*(?:am|pm)\b/gi, " ")
      // "March 14", "14 March", "Mar. 3rd"
      .replace(new RegExp(String.raw`\b(?:${MONTHS})\.?\s+\d{1,2}(?:st|nd|rd|th)?\b`, "gi"), " ")
      .replace(new RegExp(String.raw`\b\d{1,2}(?:st|nd|rd|th)?\s+(?:${MONTHS})\b`, "gi"), " ")
      // course codes: "CHEM 201", "MATH201", "ACC-2010"
      .replace(/\b[A-Za-z]{2,5}[\s-]?\d{3,4}[A-Za-z]?\b/g, " ")
      // ordinals and list numbering at the start of a line
      .replace(/\b\d+(?:st|nd|rd|th)\b/gi, " ")
      .replace(/^\s*\d+[.)]\s/gm, " ")
      // years
      .replace(/\b(?:19|20)\d{2}\b/g, " ")
  );
}

/** "1,234.50" -> "1234.5"; "93%" -> "93"; returns null if it isn't a plain number. */
function normal(raw: string): string | null {
  const n = Number(raw.replace(/[,$%]/g, ""));
  if (!Number.isFinite(n)) return null;
  return String(Math.round(n * 1000) / 1000);
}

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;

function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const n = normal(m[0]);
    if (n !== null) out.push(Number(n));
  }
  return out;
}

/** Whether `x` equals some evidence number to the digits written (so 93.4 backs 93, 93.4 and 93.40). */
function matches(x: number, evidence: Set<number>): boolean {
  if (evidence.has(x)) return true;
  const decimals = (String(x).split(".")[1] ?? "").length;
  const step = 10 ** -decimals;
  for (const e of evidence) if (Math.abs(e - x) <= step / 2 + 1e-9 && Math.abs(e - x) < 0.5) return true;
  return false;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
/** Whether some derived figure, rounded to as many decimals as the answer wrote, equals `x`. */
function matchesRounded(x: number, written: string, derived: Set<number>): boolean {
  const decimals = (written.split(".")[1] ?? "").replace(/\D/g, "").length;
  const f = 10 ** decimals;
  for (const d of derived) if (Math.round(d * f) / f === x) return true;
  return false;
}

/** Plain small counts and 100 are allowed through; anything with a % or $ still has to be backed. */
function isObvious(n: number, written: string): boolean {
  if (n === 911 || n === 988) return true; // the emergency and crisis numbers
  if (/[%$]/.test(written)) return n === 100 || n === 0;
  return Number.isInteger(n) && n >= 0 && n <= 10;
}

/**
 * The numbers in `answer` that aren't backed by `evidence` (any strings: the fact sheet, tool results, sources, the
 * conversation). A number also counts as backed when it is the sum or difference of two evidence numbers, or 100
 * minus one (the model is told it may do arithmetic on what it has). At most `limit` are returned, once each.
 */
export function unbackedNumbers(answer: string, evidence: readonly string[], limit = 5): string[] {
  const figures = new Set<number>();
  for (const e of evidence) for (const n of numbersIn(withoutLabels(e))) figures.add(n);
  // Dates and codes also appear in the evidence as written; their digits count as known, but aren't used for sums.
  const known = new Set<number>(figures);
  for (const e of evidence) for (const n of numbersIn(e)) known.add(n);
  const pool = [...figures].slice(0, 300);
  const derived = new Set<number>();
  for (let i = 0; i < pool.length; i++) {
    derived.add(round3(100 - pool[i]));
    for (let j = i; j < pool.length; j++) {
      derived.add(round3(pool[i] + pool[j]));
      derived.add(round3(Math.abs(pool[i] - pool[j])));
    }
  }
  const flagged: string[] = [];
  for (const m of withoutLabels(answer).matchAll(/[$]?\d[\d,]*(?:\.\d+)?%?/g)) {
    const written = m[0];
    const n = normal(written);
    if (n === null) continue;
    const x = Number(n);
    if (isObvious(x, written)) continue;
    if (matches(x, known) || matchesRounded(x, written, derived)) continue;
    if (!flagged.includes(written)) flagged.push(written);
    if (flagged.length >= limit) break;
  }
  return flagged;
}
