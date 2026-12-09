import Link from "next/link";
import { InfoTitle } from "@/shared/components/info-button";
import type { GpaRange } from "@/features/progress/lib/gpa-range";

const LOW = 2.5;
const HIGH = 4;
const at = (gpa: number) => `${Math.max(0, Math.min(100, ((gpa - LOW) / (HIGH - LOW)) * 100))}%`;

export interface HonorLine {
  label: string;
  minGpa: number;
}

export interface RangeData {
  /** The cumulative GPA at today's grades. */
  gpa: number | null;
  /** Where it could end, when the newest semester is still being graded. */
  range: GpaRange | null;
  /** The GPA if every goal is met (goals out of reach already counted at their best grade). */
  goal: number | null;
  /** The honors level reached today, and the next one with the distance to it. */
  earned: string | null;
  next: { label: string; gap: number } | null;
}

const panel = "rounded-[var(--radius-panel)] border bg-card p-5 shadow-[var(--shadow-box)]";

/** One bar for the cumulative GPA: the honors lines, where you are now, where it could end and your goal. */
export function GpaCard({ data, levels }: { data: RangeData; levels: readonly HonorLine[] }) {
  const { gpa, range, goal } = data;
  const hasLevels = levels.length > 0;

  return (
    <section aria-labelledby="gpa-now" className={panel}>
      <InfoTitle
        id="gpa-now"
        label="About this bar"
        className="label-caps"
        note="Your cumulative GPA once this semester ends. Likely assumes the work still to come scores like your usual; low assumes your lowest score so far; high assumes 100% on all of it. Goals counts each course at its goal grade, or at the best it can still reach."
      >
        Your GPA against the honors lines
      </InfoTitle>
      {range ? (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-primary hover:underline">See the range</summary>
          <p className="mt-2">
            Low <span className="tabular-nums">{range.low.toFixed(2)}</span> � Likely{" "}
            <span className="tabular-nums">{range.likely.toFixed(2)}</span> � High{" "}
            <span className="tabular-nums">{range.high.toFixed(2)}</span>
            {goal !== null && (
              <>
                {" "}
                � Goals <span className="tabular-nums">{goal.toFixed(2)}</span>
                {goal === range.high ? " (the most you can reach)" : ""}
              </>
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Low assumes the work still to come scores your lowest so far; high assumes 100% on all of it.
          </p>
        </details>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          The range shows for the newest semester while it is being graded.
        </p>
      )}

      <div className="relative mt-9 h-1.5 rounded-full bg-muted" role="img" aria-label="GPA against the honors lines">
        {range && (
          <span
            className="absolute inset-y-0 rounded-full bg-primary/25"
            style={{ left: at(range.low), width: `calc(${at(range.high)} - ${at(range.low)})` }}
            title={`Could finish ${range.low.toFixed(2)} to ${range.high.toFixed(2)}`}
          />
        )}
        {goal !== null && (
          <span
            className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-primary"
            style={{ left: at(goal) }}
            title={`If I hit my goals: ${goal.toFixed(2)}`}
          />
        )}
        {gpa !== null && (
          <span
            className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card"
            style={{ left: at(gpa) }}
            title={`Now ${gpa.toFixed(2)}`}
          />
        )}
        {levels.map((l) => (
          <span
            key={l.label}
            className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-primary/70"
            style={{ left: at(l.minGpa) }}
            title={`${l.label}: ${l.minGpa.toFixed(2)}`}
          >
            <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted-foreground">
              {l.minGpa.toFixed(2)}
            </span>
          </span>
        ))}
      </div>

      <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <li>
          <span className="mr-1.5 inline-block size-2.5 rounded-full border-2 border-foreground align-middle" />
          Now
        </li>
        {range && (
          <li>
            <span className="mr-1.5 inline-block h-1.5 w-4 rounded-full bg-primary/25 align-middle" />
            Low to high range
          </li>
        )}
        {goal !== null && (
          <li>
            <span className="mr-1.5 inline-block size-2 rotate-45 bg-primary align-middle" />
            If I hit my goals
          </li>
        )}
        {levels.map((l) => (
          <li key={l.label}>
            <span className="mr-1.5 inline-block h-3 w-0.5 bg-primary/70 align-middle" />
            {l.label}
          </li>
        ))}
      </ul>

      {hasLevels && (
        <p className="mt-4 flex flex-wrap items-baseline gap-x-2 text-sm">
          <span>{data.earned ? `${data.earned} today` : "Below the lowest honors line today"}</span>
          {data.next && (
            <span className="text-muted-foreground">
              · {data.next.gap.toFixed(2)} to {data.next.label}
            </span>
          )}
          <Link href="/settings/grading" className="text-primary hover:underline">
            Change the honors lines
          </Link>
        </p>
      )}
    </section>
  );
}
