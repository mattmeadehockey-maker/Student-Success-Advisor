import Link from "next/link";
import type { StatisticsContext } from "@/shared/data/statistics";
import { cn } from "@/shared/lib/utils";
import { GOAL_STATE_LABEL, goalRow, type GoalRow } from "@/features/progress/lib/goals";

const pct = (n: number) => `${Math.round(n)}%`;
const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** One course: a line from 0 to 100 with a ring where you usually score and a bar where you need to be. */
function GoalLine({ row }: { row: GoalRow }) {
  const hasLine = row.needed !== null && row.needed > 0;
  return (
    <li className="py-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link href={`/courses/${row.courseId}`} className="flex items-center gap-2 font-medium hover:underline">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: row.color }} aria-hidden />
          {row.code}
        </Link>
        <span
          className={cn(
            "text-xs",
            row.state === "on-pace" || row.state === "safe" ? "text-emerald-700" : "text-muted-foreground",
            row.state === "out-of-reach" && "text-amber-700",
          )}
        >
          Goal {row.goalLabel} · {GOAL_STATE_LABEL[row.state]}
        </span>
      </div>

      {hasLine ? (
        <>
          <div
            className="relative mt-4 h-1.5 rounded-full bg-muted"
            role="img"
            aria-label={`Needed ${pct(row.needed as number)}, usual ${row.usual === null ? "unknown" : pct(row.usual)}`}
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
                title={`You usually score ${pct(row.usual)}`}
              />
            )}
            <span
              className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
              style={{ left: `${clamp(row.needed as number)}%` }}
              title={`You need ${pct(row.needed as number)}`}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>
              <span className="mr-1 inline-block size-2.5 rounded-full border-2 border-foreground align-middle" />
              You usually score {row.usual === null ? "—" : pct(row.usual)}
            </span>
            <span>
              <span className="mr-1 inline-block h-3 w-1 rounded-full bg-primary align-middle" />
              You need {pct(row.needed as number)}
              {(row.needed as number) > 100 && " (more than 100%)"}
            </span>
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          {row.state === "safe"
            ? "Whatever you score on the rest, you still reach this goal."
            : row.state === "done"
              ? "Nothing left to score."
              : "Not enough graded work to compare yet."}
        </p>
      )}
    </li>
  );
}

/** Progress → Goals. */
export function GoalsTab({ ctx }: { ctx: StatisticsContext }) {
  const rows = ctx.courses.map(goalRow);
  return (
    <div className="space-y-4">
      <section
        aria-label="Goals by course"
        className="rounded-[var(--radius-panel)] border bg-card px-6 shadow-[var(--shadow-box)]"
      >
        <ul className="divide-y">
          {rows.map((r) => (
            <GoalLine key={r.courseId} row={r} />
          ))}
        </ul>
      </section>
      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 text-sm shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer font-medium">How these are measured</summary>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          <li>
            <span className="font-medium text-foreground">You need.</span> The average score you must earn on every
            assignment still to come to finish the course at your goal grade.
          </li>
          <li>
            <span className="font-medium text-foreground">You usually score.</span> Your average on the same kind of
            work in that course (exams, homework and so on), weighted by what each remaining assignment is worth. With
            fewer than two graded items of a kind, your course grade stands in.
          </li>
        </ul>
      </details>
    </div>
  );
}
