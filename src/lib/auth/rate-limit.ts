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

const keyOf = (limit: Limit, who: string) => `${limit.name}|${who}`;

/** Milliseconds until the address may try again, or 0 when it may now. */
export function limitedFor(limit: Limit, who: string, now: number = Date.now()): number {
  const w = buckets.get(keyOf(limit, who));
  if (!w || now - w.startedAt >= limit.windowMs) return 0;
  return w.count >= limit.max ? w.startedAt + limit.windowMs - now : 0;
}

export function recordHit(limit: Limit, who: string, now: number = Date.now()): void {
  if (buckets.size > PRUNE_ABOVE) {
    for (const [k, w] of buckets)
      if (now - w.startedAt >= Math.max(SIGN_IN_FAILURES.windowMs, SIGN_UPS.windowMs)) buckets.delete(k);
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
