/**
 * The Advisor's visit counter: a plain cookie (no personal data) the page reads on the server, so the greeting line,
 * the suggested question and the daily habit change on every visit without a flash after load. The page bumps it in
 * the browser once it has shown. Pure; safe on server and client.
 */

export const VISIT_COOKIE = "ssa_visit";

/** The visit number in the cookie, or 0. */
export function parseVisit(value: string | undefined | null): number {
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : 0;
}

/** The cookie that moves the counter on to the next visit (a year long, sent only to this site). */
export function nextVisitCookie(visit: number): string {
  const next = visit >= 1_000_000 ? 0 : visit + 1;
  return `${VISIT_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
}

/** The item for this visit, going round the list in order so nothing repeats until every item has shown. */
export function pickForVisit<T>(items: readonly T[], visit: number): T | null {
  if (items.length === 0) return null;
  return items[((visit % items.length) + items.length) % items.length];
}
