import { CONFIDENCE_THRESHOLDS } from "./constants";

export type Confidence = "hidden" | "low" | "medium" | "high";

/** How much to trust a statistic built from `sampleSize` graded scores. */
export function confidenceFor(sampleSize: number): Confidence {
  if (sampleSize < CONFIDENCE_THRESHOLDS.low) return "hidden";
  if (sampleSize < CONFIDENCE_THRESHOLDS.medium) return "low";
  if (sampleSize < CONFIDENCE_THRESHOLDS.high) return "medium";
  return "high";
}

export const CONFIDENCE_LABEL: Record<Exclude<Confidence, "hidden">, string> = {
  low: "Low confidence",
  medium: "Medium confidence",
  high: "High confidence",
};
