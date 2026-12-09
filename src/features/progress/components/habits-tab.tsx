import type { StatisticsContext } from "@/shared/data/statistics";
import { byKindFor, crunchFor, monthsFor, timingFor } from "@/shared/data/cached-stats";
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
  const months = monthsFor(ctx);
  const crunch = crunchFor(ctx);
  const noTiming = timing.coverage.timed === 0;
  return (
    <div className="space-y-4">
      {noTiming && crunch.graded > 0 && (
        <section aria-labelledby="habit-crunch" className={panel}>
          <InfoTitle
            id="habit-crunch"
            label="About these bars"
            className="label-caps"
            note={
              <>
                Each graded item is grouped by how many items were due in the same Monday-to-Sunday week. Each bar is
                your average score in that group; the number in brackets is how many graded items it rests on. It needs
                only due dates and scores.
              </>
            }
          >
            Score by how busy the week was
          </InfoTitle>
          {crunch.takeaway && <p className="mt-2 text-lg font-light">{crunch.takeaway}</p>}
          <Bars rows={crunch.groups.map((g) => ({ label: g.label, avg: g.avg, count: g.count }))} />
          <p className="mt-4 text-xs text-muted-foreground">
            Shown because Canvas hasn&apos;t given submission times (that needs a Canvas token in Settings). Groups of
            three or more items are needed before they are compared.
          </p>
        </section>
      )}
      {!(noTiming && crunch.graded > 0) && (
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
          {(timing.takeaway ?? timing.fallback) && (
            <p className="mt-2 text-lg font-light">{timing.takeaway ?? timing.fallback}</p>
          )}
          {timing.coverage.timed > 0 ? (
            <Bars rows={timing.buckets.map((b) => ({ label: b.label, avg: b.avg, count: b.count }))} />
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              {timing.coverage.graded === 0
                ? "Nothing is graded yet this semester. Once scores arrive, this shows how early you hand work in and how it scores."
                : `None of the ${timing.coverage.graded} graded ${timing.coverage.graded === 1 ? "item has" : "items have"} a submission time. Canvas only records one for work handed in through Canvas, so work submitted on paper or in class can't be timed.`}
            </p>
          )}
          <p className="mt-4 text-xs text-muted-foreground">
            {timing.coverage.graded === 0
              ? null
              : `Canvas gave a deadline and submission time for ${timing.coverage.timed} of ${timing.coverage.graded} graded items.${
                  timing.coverage.timed > 0 && timing.takeaway === null
                    ? " Groups of three or more items are needed before the bars are compared."
                    : ""
                }`}
          </p>
        </section>
      )}

      <section aria-labelledby="habit-months" className={panel}>
        <InfoTitle
          id="habit-months"
          label="About these bars"
          className="label-caps"
          note={
            <>
              Each bar is your average score on graded work due in that month. The number in brackets is how many graded
              items it rests on. It needs no submission times, so it fills in as soon as grades arrive.
            </>
          }
        >
          Score by month
        </InfoTitle>
        {months.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            No graded work with a due date yet. Averages by month appear as scores come in.
          </p>
        ) : (
          <>
            {months.length > 1 && (
              <p className="mt-2 text-lg font-light">
                {months.at(-1)!.avg >= months[0].avg
                  ? `Your average has gone from ${Math.round(months[0].avg)}% in ${months[0].label} to ${Math.round(months.at(-1)!.avg)}% in ${months.at(-1)!.label}.`
                  : `Your average has slipped from ${Math.round(months[0].avg)}% in ${months[0].label} to ${Math.round(months.at(-1)!.avg)}% in ${months.at(-1)!.label}.`}
              </p>
            )}
            <Bars rows={months.map((m) => ({ label: m.label, avg: m.avg, count: m.count }))} />
          </>
        )}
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
          <p className="mt-2 text-sm text-muted-foreground">
            No graded work this semester yet. Averages by assignment, quiz, exam and so on appear as scores come in.
          </p>
        ) : (
          <Bars rows={kinds.rows.map((r) => ({ label: r.label, avg: r.avg, count: r.count }))} />
        )}
        {kinds.rows.length > 0 && <p className="mt-4 text-xs text-muted-foreground">{confidenceText(kinds.sample)}</p>}
      </section>
    </div>
  );
}
