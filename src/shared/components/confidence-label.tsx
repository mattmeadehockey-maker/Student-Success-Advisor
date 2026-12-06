import { CONFIDENCE_LABEL, confidenceFor, confidenceText } from "@/shared/stats/confidence";
import { cn } from "@/shared/lib/utils";

const STYLE = {
  hidden: "bg-muted text-muted-foreground",
  low: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  medium: "bg-accent text-foreground",
  high: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
} as const;

/** "Limited / Some / Strong data · N grades", worked out from how many graded scores a statistic uses. */
export function ConfidenceLabel({
  sampleSize,
  className,
  limitedFloor = false,
  quietWhenStrong = false,
}: {
  sampleSize: number;
  className?: string;
  /** Show "Limited data" instead of "Not enough data yet" for a handful of scores (a recommendation is already built on them). */
  limitedFloor?: boolean;
  /** Show nothing when there is plenty of data: the label is only worth reading when the data is thin. */
  quietWhenStrong?: boolean;
}) {
  const measured = confidenceFor(sampleSize);
  if (quietWhenStrong && measured === "high") return null;
  const level = limitedFloor && measured === "hidden" ? "low" : measured;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap",
        STYLE[level],
        className,
      )}
      title={`Based on ${sampleSize} graded score${sampleSize === 1 ? "" : "s"}`}
    >
      {measured === "hidden" && limitedFloor
        ? `${CONFIDENCE_LABEL.low} · ${sampleSize} grade${sampleSize === 1 ? "" : "s"}`
        : confidenceText(sampleSize)}
    </span>
  );
}
