/**
 * Slows down guessing: after a few wrong passwords for one username, sign-in for it waits.
 * Kept in memory (one server process), keyed by lowercase username, known or not, so the
 * answer never reveals which usernames exist. Pure apart from the clock, which is passed in.
 */

export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60_000;
export const LOCK_MS = 15 * 60_000;

interface Entry {
  failures: number;
  firstAt: number;
  lockedUntil: number;
}

const entries = new Map<string, Entry>();

const keyOf = (username: string) => username.trim().toLowerCase();

/** Milliseconds left on a lock, or 0 when sign-in is allowed. */
export function lockedFor(username: string, now: number = Date.now()): number {
  const e = entries.get(keyOf(username));
  return e && e.lockedUntil > now ? e.lockedUntil - now : 0;
}

export function recordFailure(username: string, now: number = Date.now()): void {
  const key = keyOf(username);
  const e = entries.get(key);
  const lockEnded = e !== undefined && e.lockedUntil > 0 && e.lockedUntil <= now;
  if (!e || lockEnded || now - e.firstAt > WINDOW_MS) {
    entries.set(key, { failures: 1, firstAt: now, lockedUntil: 0 });
    return;
  }
  e.failures += 1;
  if (e.failures >= MAX_FAILURES) e.lockedUntil = now + LOCK_MS;
}

export function recordSuccess(username: string): void {
  entries.delete(keyOf(username));
}

/** For tests. */
export function resetThrottle(): void {
  entries.clear();
}
