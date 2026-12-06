/**
 * Owns how sure a statistic sounds: hidden, Low, Medium or High confidence from how many graded scores it rests on
 * (the cutoffs are CONFIDENCE_THRESHOLDS in src/lib/config.ts).
 */

import { CONFIDENCE_THRESHOLDS } from "@/shared/config";

export type Confidence = "hidden" | "low" | "medium" | "high";

/** How much to trust a statistic built from `sampleSize` graded scores. */
export function confidenceFor(sampleSize: number): Confidence {
  if (sampleSize < CONFIDENCE_THRESHOLDS.low) return "hidden";
  if (sampleSize < CONFIDENCE_THRESHOLDS.medium) return "low";
  if (sampleSize < CONFIDENCE_THRESHOLDS.high) return "medium";
  return "high";
}

/** Plain words for how much data a statistic rests on. */
export const CONFIDENCE_LABEL: Record<Exclude<Confidence, "hidden">, string> = {
  low: "Limited data",
  medium: "Some data",
  high: "Strong data",
};

/** "Strong data · 38 grades", or "Not enough data yet" under 5 scores. */
export function confidenceText(sampleSize: number): string {
  const level = confidenceFor(sampleSize);
  if (level === "hidden") return "Not enough data yet";
  return `${CONFIDENCE_LABEL[level]} · ${sampleSize} ${sampleSize === 1 ? "grade" : "grades"}`;
}
