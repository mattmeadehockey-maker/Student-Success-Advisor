import Link from "next/link";
import { getSemesterGroups } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { honorLevels, honorsStatus } from "@/shared/gpa";
import { gpaPath } from "@/features/planner/lib/next";
import { GpaPath } from "@/features/planner/components/gpa-path";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";
const LOW = 2.5;
const HIGH = 4;
const at = (gpa: number) => `${Math.max(0, Math.min(100, ((gpa - LOW) / (HIGH - LOW)) * 100))}%`;

/** Progress → GPA: where the cumulative GPA stands against honors lines, credits toward graduation, and what is still needed. */
export async function GpaTab({ ctx }: { ctx: StatisticsContext }) {
  const { student, gpa } = await getSemesterGroups();
  const gpaNow = gpa.cumulative.gpa;
  const levels = honorLevels(student.honorsCutoffs);
  const status = honorsStatus(gpaNow, levels);
  const base = ctx.cumulative;
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  const required = student.creditsRequired;
  const remaining = required !== null ? Math.max(0, required - base.credits) : null;

  return (
    <div className="space-y-4">
      <section aria-labelledby="gpa-now" className={panel}>
        <h2 id="gpa-now" className="label-caps">
          Cumulative GPA
        </h2>
        <p className="figure text-5xl tabular-nums">{gpaNow === null ? "—" : gpaNow.toFixed(2)}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          If this semester&apos;s grades stay where they are today. {base.credits} graded credits so far
          {gpa.latest?.result.gpa != null && ` · this semester ${gpa.latest.result.gpa.toFixed(2)}`}
          {gpa.completed.gpa !== null && ` · before it ${gpa.completed.gpa.toFixed(2)}`}.
        </p>

        <div
          className="relative mt-10 h-1.5 rounded-full bg-muted"
          role="img"
          aria-label="Your GPA against the honors lines"
        >
          {gpaNow !== null && (
            <span
              className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card"
              style={{ left: at(gpaNow) }}
              title={`Your GPA ${gpaNow.toFixed(2)}`}
            />
          )}
          {levels.map((l) => (
            <span
              key={l.label}
              className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-primary"
              style={{ left: at(l.minGpa) }}
              title={`${l.label}: ${l.minGpa.toFixed(2)}`}
            >
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-muted-foreground">
                {l.minGpa.toFixed(2)}
              </span>
            </span>
          ))}
        </div>
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          {levels.map((l) => (
            <li key={l.label}>
              <span className="mr-1.5 inline-block h-3 w-0.5 bg-primary align-middle" />
              {l.label} {l.minGpa.toFixed(2)}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          {status.earned
            ? `At this GPA you would be at ${status.earned.label} level.`
            : "Below the lowest honors line right now."}
          {status.next && gpaNow !== null && (
            <span className="text-muted-foreground">
              {" "}
              {(status.next.minGpa - gpaNow).toFixed(2)} to {status.next.label}.
            </span>
          )}{" "}
          <Link href="/settings/grading" className="text-primary hover:underline">
            Change the lines
          </Link>
        </p>
      </section>

      <section aria-labelledby="gpa-needed" className={panel}>
        <h2 id="gpa-needed" className="label-caps">
          What you still need
        </h2>
        {required === null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Add how many credits you need to graduate in{" "}
            <Link href="/settings/grading" className="text-primary hover:underline">
              Settings → Grade scale &amp; GPA
            </Link>{" "}
            to see the GPA you need on the rest of your degree.
          </p>
        ) : (
          <>
            <div className="mt-2 flex items-center gap-4">
              <div
                className="h-2 flex-1 rounded-full bg-muted"
                role="img"
                aria-label={`${base.credits} of ${required} credits`}
              >
                <div
                  className="h-full rounded-full bg-primary/70"
                  style={{ width: `${Math.min(100, (base.credits / required) * 100)}%` }}
                />
              </div>
              <span className="text-sm tabular-nums text-muted-foreground">
                {base.credits} of {required} credits
              </span>
            </div>
            {remaining === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">You have the credits needed to graduate.</p>
            ) : (
              <ul className="mt-4 divide-y text-sm">
                {levels.map((l) => {
                  const p = gpaPath(base, l.minGpa, remaining as number, top);
                  return (
                    <li key={l.label} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span>
                        {l.label} <span className="text-muted-foreground">({l.minGpa.toFixed(2)})</span>
                      </span>
                      <span className="tabular-nums">
                        {p.status === "invalid"
                          ? "—"
                          : p.status === "secure"
                            ? "Already secure"
                            : p.status === "out-of-reach"
                              ? `Out of reach (needs ${p.needed.toFixed(2)})`
                              : `${p.needed.toFixed(2)} GPA on your last ${remaining} credits`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 text-sm shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer font-medium">Try your own target</summary>
        <div className="mt-3">
          <GpaPath base={base} top={top} />
        </div>
      </details>
    </div>
  );
}
