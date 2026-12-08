import Link from "next/link";
import type { StatisticsContext } from "@/shared/data/statistics";
import { GradeLetter } from "@/shared/components/grade-letter";
import { InfoTitle } from "@/shared/components/info-button";
import { cn } from "@/shared/lib/utils";
import { GOAL_STATE_LABEL, goalRow, type GoalRow } from "@/features/progress/lib/goals";

const pct = (n: number) => `${Math.round(n)}%`;
const clamp = (n: number) => Math.max(0, Math.min(100, n));

const STATE_TONE: Record<GoalRow["state"], string> = {
  safe: "bg-emerald-500/10 text-emerald-700",
  "on-pace": "bg-emerald-500/10 text-emerald-700",
  stretch: "bg-amber-500/10 text-amber-700",
  "out-of-reach": "bg-destructive/10 text-destructive",
  done: "bg-muted text-muted-foreground",
  "no-data": "bg-muted text-muted-foreground",
};

/** One course: a line from 0 to 100 with a ring where you usually score and a bar where you need to be. */
function GoalLine({ row }: { row: GoalRow }) {
  const hasLine = row.needed !== null && row.needed > 0;
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/courses/${row.courseId}`} className="flex items-center gap-2 font-medium hover:underline">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: row.color }} aria-hidden />
          {row.code}
        </Link>
        <span className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">Goal</span>
          <GradeLetter grade={row.goalLabel} />
          <span className={cn("rounded-full px-2 py-0.5 font-medium", STATE_TONE[row.state])}>
            {GOAL_STATE_LABEL[row.state]}
          </span>
        </span>
      </div>

      {hasLine ? (
        <div
          className="relative mt-10 h-1.5 rounded-full bg-muted"
          role="img"
          aria-label={`Need ${pct(row.needed as number)}, usual ${row.usual === null ? "unknown" : pct(row.usual)}`}
        >
          {row.usual !== null && row.needed !== null && (
            <div
              className="absolute inset-y-0 rounded-full bg-primary/30"
              style={{
                left: `${clamp(Math.min(row.usual, row.needed))}%`,
                width: `${Math.abs(clamp(row.needed) - clamp(row.usual))}%`,
              }}
            />
          )}
          {row.usual !== null && (
            <span
              className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card"
              style={{ left: `${clamp(row.usual)}%` }}
            >
              <span
                className={cn(
                  "absolute bottom-full mb-2 text-[11px] whitespace-nowrap text-muted-foreground",
                  row.usual > 85 ? "right-0" : "left-1/2 -translate-x-1/2",
                )}
              >
                Usual {pct(row.usual)}
              </span>
            </span>
          )}
          <span
            className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
            style={{ left: `${clamp(row.needed as number)}%` }}
          >
            <span
              className={cn(
                "absolute top-full mt-2 text-[11px] font-medium whitespace-nowrap text-primary",
                (row.needed as number) > 85 ? "right-0" : "left-1/2 -translate-x-1/2",
              )}
            >
              Need {pct(row.needed as number)}
            </span>
          </span>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          {row.state === "safe" ? "Nothing more needed." : row.state === "done" ? "Nothing left to score." : "—"}
        </p>
      )}
      {hasLine && <div className="h-5" aria-hidden />}
    </li>
  );
}

/** Progress → Goals. */
export function GoalsTab({ ctx }: { ctx: StatisticsContext }) {
  const rows = ctx.courses.map(goalRow);
  return (
    <section
      aria-labelledby="goals-title"
      className="rounded-[var(--radius-panel)] border bg-card px-6 pt-5 shadow-[var(--shadow-box)]"
    >
      <InfoTitle
        id="goals-title"
        label="About need versus usual"
        className="label-caps"
        note={
          <>
            Need is the average you must score on the work still to come to reach your goal. Usual is your average on
            that kind of work, weighted by what each item is worth.
          </>
        }
      >
        Need vs usual
      </InfoTitle>
      <ul className="divide-y">
        {rows.map((r) => (
          <GoalLine key={r.courseId} row={r} />
        ))}
      </ul>
    </section>
  );
}
