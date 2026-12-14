/**
 * Per-address limits for sign-in and sign-up, kept in memory (one server process). The sign-in lock in
 * throttle.ts is per username; this one is per address, so one machine can't try many usernames or make
 * accounts in bulk. The clock is passed in so tests don't wait.
 */

interface Window {
  count: number;
  startedAt: number;
}

const buckets = new Map<string, Window>();
const PRUNE_ABOVE = 5000;

export interface Limit {
  name: string;
  max: number;
  windowMs: number;
}

/** Wrong sign-in attempts from one address. */
export const SIGN_IN_FAILURES: Limit = { name: "sign-in", max: 20, windowMs: 15 * 60_000 };
/** Sign-up attempts (good or bad, so guessing invite codes is slowed too) from one address. */
export const SIGN_UPS: Limit = { name: "sign-up", max: 10, windowMs: 60 * 60_000 };

/** Fetches of one calendar feed link per hour (apps poll every few hours), and wrong-link guesses per address. */
/** Visit-counter beacons from one address (the public pages); well above any person, well below a flood. */
export const VISITS: Limit = { name: "visit", max: 120, windowMs: 60 * 60_000 };
export const FEED_FETCHES: Limit = { name: "feed", max: 60, windowMs: 60 * 60_000 };
export const FEED_GUESSES: Limit = { name: "feed-guess", max: 30, windowMs: 15 * 60_000 };

/**
 * New demos opened from /demo by one address. Each one seeds a student, so this keeps bots from filling the database.
 * 60 an hour, because a whole campus can sit behind one address; the hourly cleanup removes demos after a day.
 */
export const DEMO_STARTS: Limit = { name: "demo", max: 60, windowMs: 60 * 60_000 };

/** "Send the link again" for one account: once a minute, and a few times an hour. */
export const VERIFY_RESEND_MINUTE: Limit = { name: "verify-minute", max: 1, windowMs: 60_000 };
export const VERIFY_RESEND_HOUR: Limit = { name: "verify-hour", max: 5, windowMs: 60 * 60_000 };
/** "Forgot password" requests, per address and per email typed, so nobody can flood an inbox. */
export const RESET_REQUESTS_IP: Limit = { name: "reset-ip", max: 10, windowMs: 60 * 60_000 };
export const RESET_REQUESTS_EMAIL: Limit = { name: "reset-email", max: 3, windowMs: 60 * 60_000 };
/** Pilot requests from /pilot per address: a real office sends one or two. */
export const PILOT_REQUESTS: Limit = { name: "pilot", max: 5, windowMs: 60 * 60_000 };
/** Tries at a link's token (verify or reset) from one address. */
export const TOKEN_TRIES: Limit = { name: "token", max: 30, windowMs: 15 * 60_000 };

/** The longest window above; buckets older than this can be forgotten. */
const LONGEST_WINDOW_MS = 60 * 60_000;

const keyOf = (limit: Limit, who: string) => `${limit.name}|${who}`;

/** Milliseconds until the address may try again, or 0 when it may now. */
export function limitedFor(limit: Limit, who: string, now: number = Date.now()): number {
  const w = buckets.get(keyOf(limit, who));
  if (!w || now - w.startedAt >= limit.windowMs) return 0;
  return w.count >= limit.max ? w.startedAt + limit.windowMs - now : 0;
}

export function recordHit(limit: Limit, who: string, now: number = Date.now()): void {
  if (buckets.size > PRUNE_ABOVE) {
    for (const [k, w] of buckets) if (now - w.startedAt >= LONGEST_WINDOW_MS) buckets.delete(k);
  }
  const key = keyOf(limit, who);
  const w = buckets.get(key);
  if (!w || now - w.startedAt >= limit.windowMs) buckets.set(key, { count: 1, startedAt: now });
  else w.count += 1;
}

export function waitText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `Too many tries from this connection. Wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`;
}

/** For tests. */
export function resetRateLimits(): void {
  buckets.clear();
}
