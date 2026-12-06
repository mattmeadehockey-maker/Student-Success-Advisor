import { CourseDot } from "@/shared/components/course-chip";
import { cn } from "@/shared/lib/utils";
import type { HeadedRow, WhereHeaded, WorthMost } from "@/features/planner/lib/outlook";
import { ConfidenceLabel } from "@/shared/components/confidence-label";
import { confidenceFor } from "@/shared/stats/confidence";
import { ShowDetail } from "@/shared/components/show-detail";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";
import { pct } from "@/features/insights/components/driver-parts";

/** The frame the Overview's cards share. */
function Box({
  id,
  title,
  sample,
  takeaway,
  children,
}: {
  id: string;
  title: string;
  sample: number;
  takeaway: string | null;
  children: React.ReactNode;
}) {
  return (
    <article id={id} className="flex min-w-0 scroll-mt-16 flex-col gap-3 rounded-md border bg-card p-4">
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-bold">{title}</h3>
        <ConfidenceLabel sampleSize={sample} quietWhenStrong />
      </header>
      {takeaway && <p className="text-sm font-bold">{takeaway}</p>}
      {takeaway ? <ShowDetail boxId={id}>{children}</ShowDetail> : children}
      {confidenceFor(sample) === "hidden" && (
        <p className="text-xs text-muted-foreground">
          Needs at least {CONFIDENCE_THRESHOLDS.low} graded scores; there {sample === 1 ? "is" : "are"} {sample} so far.
        </p>
      )}
    </article>
  );
}

function dueText(date: Date | null, waiting: boolean, timeZone: string): string {
  if (!date) return "No due date";
  const day = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(
    date,
  );
  return waiting ? `Was due ${day}` : `Due ${day}`;
}

/** The biggest work still to come, across every class. */
export function WorthMostBox({ worth, timeZone }: { worth: WorthMost; timeZone: string }) {
  return (
    <Box id="worth-most" title="What's still worth the most" sample={worth.sample} takeaway={worth.takeaway}>
      {worth.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No work is left that counts toward a grade.</p>
      ) : (
        <ol className="space-y-2 text-sm">
          {worth.items.map((item) => (
            <li key={`${item.courseId}-${item.title}`} className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block break-words font-medium">{item.title}</span>
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <CourseDot color={item.color} />
                    {item.code}
                  </span>
                  <span>{dueText(item.dueAt, item.waiting, timeZone)}</span>
                </span>
              </span>
              <span
                className="shrink-0 tabular-nums font-bold"
                title="Share of that course's final grade this one piece is worth"
              >
                {item.share >= 10 ? Math.round(item.share) : item.share.toFixed(1)}%
              </span>
            </li>
          ))}
        </ol>
      )}
    </Box>
  );
}

const ARROW: Record<HeadedRow["direction"], { symbol: string; className: string; label: string }> = {
  up: { symbol: "↑", className: "text-emerald-700 dark:text-emerald-400", label: "moving up" },
  down: { symbol: "↓", className: "text-red-700 dark:text-red-400", label: "moving down" },
  same: { symbol: "→", className: "text-muted-foreground", label: "staying put" },
};

/** The letter each class finishes at if recent scoring continues. */
export function HeadedBox({ headed }: { headed: WhereHeaded }) {
  return (
    <Box id="where-headed" title="Where you're headed" sample={headed.sample} takeaway={headed.takeaway}>
      {headed.rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No course has a graded score yet.</p>
      ) : (
        <>
          <ul className="space-y-2 text-sm">
            {headed.rows.map((r) => (
              <li key={r.courseId} className="flex items-center justify-between gap-3">
                <span className="inline-flex min-w-0 items-center gap-2 font-bold">
                  <CourseDot color={r.color} />
                  <span className="truncate">{r.code}</span>
                </span>
                <span
                  className="flex shrink-0 items-center gap-2 tabular-nums"
                  title={
                    r.assumed === null
                      ? "No work is left, so this is your final grade"
                      : `If the rest of the work scores about ${pct(r.assumed)}, like your recent scores on that kind of work`
                  }
                >
                  <span className="text-muted-foreground">
                    {r.passFail ? pct(r.percent) : `${r.letter ?? "—"} · ${pct(r.percent)}`}
                  </span>
                  <span
                    className={cn("font-bold", ARROW[r.direction].className)}
                    role="img"
                    aria-label={ARROW[r.direction].label}
                  >
                    {ARROW[r.direction].symbol}
                  </span>
                  <span className="min-w-[4.5rem] text-right font-bold">
                    {r.projectedLabel}
                    {!r.passFail && (
                      <span className="font-normal text-muted-foreground"> · {pct(r.projectedPercent)}</span>
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Assumes the rest of each course scores like your recent scores on that kind of work. Hover a row for the
            number used.
          </p>
        </>
      )}
    </Box>
  );
}
