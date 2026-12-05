import { Info } from "lucide-react";
import Link from "next/link";
import { Hint } from "@/components/ui/hint";
import { confidenceFor } from "@/lib/stats/confidence";
import { CONFIDENCE_THRESHOLDS } from "@/lib/stats/constants";
import { cn } from "@/lib/utils";
import { ConfidenceLabel } from "./confidence-label";

/**
 * The one box every statistic sits in: a small title (its subtitle is one hover away on the info icon), the bold
 * plain-English takeaway as the headline, the chart or number as the evidence, and an optional link to the page where
 * you can act on it. A confidence label appears only when the data is thin. With too few graded scores the box
 * shrinks to one muted line saying what it is waiting for, and moves below the real insights, so a thin sample never
 * looks like a finding and never takes up a box's worth of space.
 */
export function StatBox({
  id,
  title,
  subtitle,
  sampleSize,
  takeaway,
  link,
  emptyMessage,
  emptyHint,
  wide = false,
  className,
  children,
}: {
  /** Stable id other pages link to, e.g. /statistics?tab=patterns#busy-weeks. */
  id?: string;
  title: string;
  subtitle?: string;
  /** How many graded scores the statistic is built from. */
  sampleSize: number;
  /** One bold sentence built from the data, e.g. "Exams run 7.6 pts below homework." */
  takeaway?: string;
  link?: { href: string; label: string };
  /** Replaces "Not enough data yet" when the statistic has a more specific empty state. */
  emptyMessage?: string;
  /** Replaces the "needs at least 5 graded scores" line, for a statistic that waits on something else. */
  emptyHint?: string;
  /** Spans every column of the grid. */
  wide?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const hidden = confidenceFor(sampleSize) === "hidden";
  if (hidden) {
    return (
      <div
        id={id}
        className="order-last col-span-full flex min-w-0 scroll-mt-16 flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground"
      >
        <span className="font-bold text-foreground">{title}</span>
        <span>
          {emptyMessage ?? "Not enough data yet"}.{" "}
          {emptyHint ??
            `Needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores; there ${sampleSize === 1 ? "is" : "are"} ${sampleSize} so far.`}
        </span>
        {link && (
          <Link href={link.href} className="text-primary hover:underline">
            {link.label} →
          </Link>
        )}
      </div>
    );
  }
  return (
    <article
      id={id}
      className={cn(
        "flex min-w-0 scroll-mt-16 flex-col gap-3 rounded-md border bg-card p-4",
        wide && "col-span-full",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="flex min-w-0 flex-1 basis-40 items-center gap-1.5 text-xs font-bold text-muted-foreground">
          {title}
          {subtitle && (
            <Hint note={subtitle} className="no-underline">
              <Info className="size-3.5" aria-label={subtitle} />
            </Hint>
          )}
        </h3>
        <ConfidenceLabel sampleSize={sampleSize} quietWhenStrong />
      </header>
      {takeaway && <p className="text-base font-bold">{takeaway}</p>}
      {/* Wide tables and charts scroll sideways inside the box instead of widening the page. */}
      <div className="min-w-0 overflow-x-auto text-sm">{children}</div>
      {link && (
        <Link href={link.href} className="text-xs text-primary hover:underline">
          {link.label} →
        </Link>
      )}
    </article>
  );
}

/** What a stat box looks like while its numbers load. */
export function StatBoxSkeleton({ wide = false }: { wide?: boolean }) {
  return (
    <div
      className={cn("flex flex-col gap-3 rounded-md border bg-card p-4", wide && "col-span-full")}
      role="status"
      aria-label="Loading"
    >
      <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded bg-muted" />
      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
    </div>
  );
}
