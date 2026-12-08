import type { StatisticsContext } from "@/shared/data/statistics";
import { byKindFor, timingFor } from "@/shared/data/cached-stats";
import { confidenceText } from "@/shared/stats/confidence";
import { InfoTitle } from "@/shared/components/info-button";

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
        <InfoTitle
          id="habit-timing"
          label="About these bars"
          className="label-caps"
          note={
            <>
              Each bar is your average score on graded work in that group. The number in brackets is how many graded
              items it rests on.
            </>
          }
        >
          Score by when you hand work in
        </InfoTitle>
        {timing.takeaway && <p className="mt-2 text-lg font-light">{timing.takeaway}</p>}
        {timing.sample === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Needs graded work with submission times.</p>
        ) : (
          <Bars rows={timing.buckets.map((b) => ({ label: b.label, avg: b.avg, count: b.count }))} />
        )}
        <p className="mt-4 text-xs text-muted-foreground">{confidenceText(timing.sample)}</p>
      </section>

      <section aria-labelledby="habit-kind" className={panel}>
        <InfoTitle
          id="habit-kind"
          label="About these bars"
          className="label-caps"
          note={
            <>
              Each bar is your average score on that kind of graded work. The number in brackets is how many graded
              items it rests on.
            </>
          }
        >
          Score by kind of work
        </InfoTitle>
        {kinds.takeaway && <p className="mt-2 text-lg font-light">{kinds.takeaway}</p>}
        {kinds.rows.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Needs a few graded items first.</p>
        ) : (
          <Bars rows={kinds.rows.map((r) => ({ label: r.label, avg: r.avg, count: r.count }))} />
        )}
        <p className="mt-4 text-xs text-muted-foreground">{confidenceText(kinds.sample)}</p>
      </section>
    </div>
  );
}
