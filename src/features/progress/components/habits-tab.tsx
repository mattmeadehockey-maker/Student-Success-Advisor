import type { StatisticsContext } from "@/shared/data/statistics";
import { byKindFor, timingFor } from "@/shared/data/cached-stats";
import { confidenceText } from "@/shared/stats/confidence";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

function Bars({ rows }: { rows: { label: string; avg: number | null; count: number }[] }) {
  return (
    <ul className="mt-4 space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[10rem_minmax(0,1fr)_5rem] items-center gap-3 text-sm">
          <span className="truncate">{r.label}</span>
          <div
            className="h-2 rounded-full bg-muted"
            role="img"
            aria-label={`${r.label}: ${r.avg === null ? "no data" : `${Math.round(r.avg)}%`}`}
          >
            {r.avg !== null && (
              <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.min(100, r.avg)}%` }} />
            )}
          </div>
          <span className="text-right tabular-nums text-muted-foreground">
            {r.avg === null ? "—" : `${Math.round(r.avg)}%`} <span className="text-xs">({r.count})</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Progress → Habits: average score by when work was handed in, and by kind of work. Each shows how much data is behind it. */
export function HabitsTab({ ctx }: { ctx: StatisticsContext }) {
  const timing = timingFor(ctx);
  const kinds = byKindFor(ctx);
  return (
    <div className="space-y-4">
      <section aria-labelledby="habit-timing" className={panel}>
        <h2 id="habit-timing" className="label-caps">
          Score by when you hand work in
        </h2>
        {timing.takeaway && <p className="mt-2 text-lg font-light">{timing.takeaway}</p>}
        {timing.sample === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Needs graded work with a deadline and a submission time, which comes from Canvas.
          </p>
        ) : (
          <Bars rows={timing.buckets.map((b) => ({ label: b.label, avg: b.avg, count: b.count }))} />
        )}
        <p className="mt-4 text-xs text-muted-foreground">{confidenceText(timing.sample)}</p>
      </section>

      <section aria-labelledby="habit-kind" className={panel}>
        <h2 id="habit-kind" className="label-caps">
          Score by kind of work
        </h2>
        {kinds.takeaway && <p className="mt-2 text-lg font-light">{kinds.takeaway}</p>}
        {kinds.rows.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Needs a few graded items first.</p>
        ) : (
          <Bars rows={kinds.rows.map((r) => ({ label: r.label, avg: r.avg, count: r.count }))} />
        )}
        <p className="mt-4 text-xs text-muted-foreground">{confidenceText(kinds.sample)}</p>
      </section>

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 text-sm shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer font-medium">How these are measured</summary>
        <p className="mt-3 text-muted-foreground">
          Each bar is your average score on graded work in that group; the number in brackets is how many graded items
          it rests on. Under 5 graded items we do not draw conclusions, and groups with little data are labeled
          &ldquo;Limited data&rdquo;.
        </p>
      </details>
    </div>
  );
}
