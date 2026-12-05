/** How old Canvas grades can get before Statistics says so. */
export const GRADES_STALE_MS = 24 * 60 * 60 * 1000;

export interface GradesNotice {
  kind: "never" | "failed" | "stale";
  /** When grades last synced successfully; null if they never have. */
  at: Date | null;
}

/**
 * Whether Statistics should warn that its grades may be out of date. Only a connected Canvas token can bring grades in,
 * so with no token there is nothing to warn about (the student enters or imports grades another way). Null = current.
 */
export function gradesNotice(input: {
  tokenConfigured: boolean;
  lastSyncedAt: Date | null;
  lastError: string | null;
  now: number;
}): GradesNotice | null {
  if (!input.tokenConfigured) return null;
  const at = input.lastSyncedAt;
  if (!at) return { kind: input.lastError ? "failed" : "never", at: null };
  if (input.lastError) return { kind: "failed", at };
  return input.now - at.getTime() > GRADES_STALE_MS ? { kind: "stale", at } : null;
}
