/**
 * A cache for statistics, one slot per student, semester and analysis.
 *
 * The key is a fingerprint of everything the statistics read (the courses and their scores, the journal, key dates,
 * the grade scale, the time zone…). Any change to that data gives a new fingerprint, so a stale result is never
 * served: the slot is recomputed and replaced. That is the invalidation; no write path has to remember to clear it.
 * Only analyses that do not read the clock are cached (the caller decides); anything that depends on "now" is
 * computed fresh on every request.
 *
 * The cache lives in the server process's memory, holds at most MAX_SLOTS results (least recently used go first),
 * and is shared by every page, so Home and the Insights tabs reuse each other's results.
 */

import { createHash } from "node:crypto";

/** What a cached analysis may read. The fingerprint covers all of it. */
export interface MemoInput {
  studentId: string;
  scope: string;
  selected: { id: string } | null;
}

export const MAX_SLOTS = 500;

const slots = new Map<string, { fingerprint: string; value: unknown }>();
const fingerprints = new WeakMap<object, string>();
const counts = { hits: 0, misses: 0 };

function replacer(_key: string, value: unknown) {
  if (value instanceof Map) return { __map: [...value.entries()] };
  if (value instanceof Set) return { __set: [...value.values()] };
  return value;
}

/** A hash of the whole input; worked out once per input object (one per request). */
export function fingerprintOf(input: object): string {
  let fp = fingerprints.get(input);
  if (fp === undefined) {
    fp = createHash("sha1").update(JSON.stringify(input, replacer)).digest("base64");
    fingerprints.set(input, fp);
  }
  return fp;
}

/** Outside production a cached result is frozen, so code that changes a shared result fails loudly in dev and tests. */
function freeze<T>(value: T, seen = new Set<unknown>()): T {
  if (value === null || typeof value !== "object" || seen.has(value) || Object.isFrozen(value)) return value;
  seen.add(value);
  if (value instanceof Map) value.forEach((v) => freeze(v, seen));
  else if (value instanceof Set) value.forEach((v) => freeze(v, seen));
  else if (!(value instanceof Date)) for (const v of Object.values(value)) freeze(v, seen);
  return Object.freeze(value);
}

/**
 * The cached result of `compute` for this input's student, semester and analysis, if the data is unchanged since it
 * was worked out; otherwise computes it and keeps it. `compute` must be pure and must not read the clock.
 */
export function memoStats<T>(input: MemoInput, analysis: string, compute: () => T): T {
  const slot = `${input.studentId}|${input.scope}|${input.selected?.id ?? ""}|${analysis}`;
  const fingerprint = fingerprintOf(input);
  const hit = slots.get(slot);
  if (hit && hit.fingerprint === fingerprint) {
    counts.hits++;
    // Most recently used goes to the back.
    slots.delete(slot);
    slots.set(slot, hit);
    return hit.value as T;
  }
  counts.misses++;
  let value = compute();
  if (process.env.NODE_ENV !== "production") value = freeze(value);
  slots.delete(slot);
  slots.set(slot, { fingerprint, value });
  while (slots.size > MAX_SLOTS) slots.delete(slots.keys().next().value!);
  return value;
}

/** Drops a student's cached results (all of them with no id). Used when an account is deleted, and by tests. */
export function clearStatsCache(studentId?: string) {
  if (studentId !== undefined) {
    for (const key of [...slots.keys()]) if (key.startsWith(`${studentId}|`)) slots.delete(key);
    return;
  }
  slots.clear();
  counts.hits = 0;
  counts.misses = 0;
}

/** How the cache is doing (for tests and measurements). */
export function statsCacheInfo() {
  return { slots: slots.size, ...counts };
}
