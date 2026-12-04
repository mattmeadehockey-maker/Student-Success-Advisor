import Link from "next/link";
import { confidenceFor } from "@/lib/stats/confidence";
import { CONFIDENCE_THRESHOLDS } from "@/lib/stats/constants";
import { cn } from "@/lib/utils";
import { ConfidenceLabel } from "./confidence-label";

/**
 * The one box every statistic sits in: a title, a one-line subtitle, a confidence label in the top
 * right, the chart or number, a bold plain-English takeaway, and an optional link to the page where
 * you can act on it. With too few graded scores it shows "Not enough data yet" instead of the
 * statistic, so a thin sample never looks like a finding.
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
        <div className="min-w-0 flex-1 basis-40">
          <h3 className="text-sm font-bold">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <ConfidenceLabel sampleSize={sampleSize} />
      </header>
      {hidden ? (
        <div className="text-sm text-muted-foreground">
          <p className="font-bold text-foreground">{emptyMessage ?? "Not enough data yet"}</p>
          <p className="text-xs">
            {emptyHint ??
              `This needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores; there ${sampleSize === 1 ? "is" : "are"} ${sampleSize} so far.`}
          </p>
        </div>
      ) : (
        <>
          {/* Wide tables and charts scroll sideways inside the box instead of widening the page. */}
          <div className="min-w-0 overflow-x-auto text-sm">{children}</div>
          {takeaway && <p className="text-sm font-bold">{takeaway}</p>}
        </>
      )}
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
