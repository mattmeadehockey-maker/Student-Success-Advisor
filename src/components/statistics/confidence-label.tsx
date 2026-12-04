import { CONFIDENCE_LABEL, confidenceFor } from "@/lib/stats/confidence";
import { cn } from "@/lib/utils";

const STYLE = {
  hidden: "bg-muted text-muted-foreground",
  low: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-400",
  medium: "bg-accent text-foreground",
  high: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-400",
} as const;

/** "Low / Medium / High confidence", worked out from how many graded scores a statistic uses. */
export function ConfidenceLabel({ sampleSize, className }: { sampleSize: number; className?: string }) {
  const level = confidenceFor(sampleSize);
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap",
        STYLE[level],
        className,
      )}
      title={`Based on ${sampleSize} graded score${sampleSize === 1 ? "" : "s"}`}
    >
      {level === "hidden" ? "Not enough data" : CONFIDENCE_LABEL[level]}
    </span>
  );
}
