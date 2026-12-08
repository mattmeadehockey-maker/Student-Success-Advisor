/**
 * The line under a course's projected grade that compares our grade with the one Canvas last reported. Pure.
 * Canvas's score is a snapshot taken at the last sync, so an old one that differs is just out of date: it is shown in
 * gray with a way to refresh it. Only a fresh one that still differs gets the amber warning.
 */

import { CANVAS_AUTO_SYNC_AFTER_MS } from "@/shared/config";

/** How far apart the two grades can be before it is worth mentioning, in percentage points. */
export const CANVAS_GAP_PTS = 1;

export type CanvasCheck =
  | { kind: "stale"; canvas: number; syncedAt: number | null }
  | { kind: "differs"; canvas: number; syncedAt: number | null };

export function canvasCheck(input: {
  ours: number | null;
  canvas: number | null;
  /** When the Canvas score was stored (ms), or null when unknown. */
  syncedAt: number | null;
  now: number;
}): CanvasCheck | null {
  const { ours, canvas, syncedAt, now } = input;
  if (ours === null || canvas === null || Math.abs(ours - canvas) <= CANVAS_GAP_PTS) return null;
  const fresh = syncedAt !== null && now - syncedAt <= CANVAS_AUTO_SYNC_AFTER_MS;
  return { kind: fresh ? "differs" : "stale", canvas, syncedAt };
}
