import { Info } from "lucide-react";
import Link from "next/link";
import { Hint } from "@/shared/ui/hint";
import { confidenceFor } from "@/shared/stats/confidence";
import { cn } from "@/shared/lib/utils";
import { ConfidenceLabel } from "./confidence-label";
import { DismissButton } from "./hideable";
import { safeId } from "./hideable-state";
import { ShowDetail } from "./show-detail";
import { EmptyInsight } from "@/features/insights/components/empty-insights";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";

/**
 * The one box every statistic sits in: a small title (its subtitle is one hover away on the info icon), the bold
 * plain-English takeaway as the headline (the box's top finding), the chart or number as the evidence behind "Show detail", and an optional link to the page where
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
  detailOpen = false,
  className,
  children,
}: {
  /** Stable id other pages link to, e.g. /insights/drivers#busy-weeks. */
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
  /** Shows the evidence from the start: for a box that is a tool to work with (the Planner's focus table), not a finding. */
  detailOpen?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const hidden = confidenceFor(sampleSize) === "hidden";
  if (hidden) {
    return (
      <EmptyInsight
        id={id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
        title={title}
        message={`${emptyMessage ?? "Not enough data yet"}. ${
          emptyHint ??
          `Needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores; there ${sampleSize === 1 ? "is" : "are"} ${sampleSize} so far.`
        }`}
        link={link}
      />
    );
  }
  return (
    <article
      id={id}
      data-hideable={id && !detailOpen ? safeId(id) : undefined}
      className={cn("ui-box ui-stack", wide && "col-span-full", className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="ui-box-title flex min-w-0 flex-1 basis-40 items-center gap-1.5">
          {title}
          {subtitle && (
            <Hint note={subtitle} className="no-underline">
              <Info className="size-3.5" aria-label={subtitle} />
            </Hint>
          )}
        </h3>
        <span className="flex items-center gap-2">
          <ConfidenceLabel sampleSize={sampleSize} quietWhenStrong />
          {id && !detailOpen && (
            <DismissButton id={id} title={`Hidden statistic: ${title}`} detail={takeaway} href={link?.href} />
          )}
        </span>
      </header>
      {takeaway && <p className="ui-finding">{takeaway}</p>}
      {/* The finding first; the evidence behind "Show detail" (open from the start for a box that is a tool rather
          than a finding). A box with no one-line finding shows its content. Wide tables and charts scroll sideways
          inside the box instead of widening the page. */}
      {takeaway && children && !detailOpen ? (
        <ShowDetail boxId={id}>{children}</ShowDetail>
      ) : (
        <div className="min-w-0 overflow-x-auto text-sm">{children}</div>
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
    <div className={cn("ui-box ui-stack", wide && "col-span-full")} role="status" aria-label="Loading">
      <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
      <div className="h-24 animate-pulse rounded bg-muted" />
      <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
    </div>
  );
}
