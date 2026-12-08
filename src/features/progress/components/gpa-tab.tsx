import Link from "next/link";
import { getSemesterGroups } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { honorLevels, honorsStatus } from "@/shared/gpa";
import { gpaPath } from "@/features/progress/lib/gpa-path";
import { GpaCard, type ScopeData } from "@/features/progress/components/gpa-card";
import { gpaRange, projectSemester, type GpaRange } from "@/features/progress/lib/gpa-range";
import { GpaPath } from "@/features/progress/components/gpa-path";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

/** Progress → GPA: where the cumulative GPA stands against honors lines, credits toward graduation, and what is still needed. */
export async function GpaTab({ ctx }: { ctx: StatisticsContext }) {
  const { student, gpa } = await getSemesterGroups();
  const levels = honorLevels(student.honorsCutoffs);
  const base = ctx.cumulative;
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  const required = student.creditsRequired;
  const remaining = required !== null ? Math.max(0, required - base.credits) : null;

  // The range only makes sense for the newest semester, which is the one still being graded.
  const projectable = ctx.scope === "this" && ctx.selected?.id === gpa.latest?.semesterId;
  const sem = projectable ? projectSemester(ctx.courses, ctx.scaleRows) : null;
  const scopeData = (g: number | null, caption: string, range: GpaRange | null, note: string): ScopeData => {
    const status = honorsStatus(g, levels);
    return {
      gpa: g,
      caption,
      range,
      earned: status.earned?.label ?? null,
      next: status.next && g !== null ? { label: status.next.label, gap: status.next.minGpa - g } : null,
      note,
    };
  };
  const rangeNote =
    " The range is where it could end: low if the work still to come scores your lowest so far, high if it all scores 100%, likely at your typical scores.";
  const all = scopeData(
    gpa.cumulative.gpa,
    `${base.credits} credits${gpa.completed.gpa !== null ? ` · before this semester ${gpa.completed.gpa.toFixed(2)}` : ""}`,
    sem ? gpaRange(sem, gpa.completed) : null,
    `Counts finished semesters plus this one at today's grades.${rangeNote}`,
  );
  const latest = gpa.latest?.result;
  const term =
    latest && latest.gpa !== null
      ? scopeData(
          latest.gpa,
          `${latest.credits} credits · ${gpa.latest!.name}`,
          sem ? gpaRange(sem) : null,
          `Only this semester's courses, at today's grades.${rangeNote}`,
        )
      : null;

  const fmt = (g: number | null) => (g === null ? null : g.toFixed(2));
  const goalsGpa = fmt(gpa.atGoals.gpa);
  const todayGpa = fmt(gpa.cumulative.gpa);
  const summary =
    fmt(gpa.completed.gpa) !== null || todayGpa !== null
      ? [
          `Your cumulative GPA is ${todayGpa ?? "not available yet"} at today's grades.`,
          goalsGpa !== null && gpa.latest
            ? `If you reach every goal grade in ${gpa.latest.name}, it becomes ${goalsGpa}.`
            : null,
        ]
          .filter(Boolean)
          .join(" ")
      : null;

  return (
    <div className="space-y-4">
      {summary && <p className="text-lg font-light">{summary}</p>}
      <GpaCard all={all} term={term} levels={levels} />

      <section aria-labelledby="gpa-needed" className={panel}>
        <h2 id="gpa-needed" className="label-caps">
          What you still need for each honors level
        </h2>
        {required === null ? (
          <p className="mt-2 text-sm text-muted-foreground">
            <Link href="/settings/grading" className="text-primary hover:underline">
              Add your credits to graduate in Settings to see what you need
            </Link>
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
              <p className="mt-3 text-sm text-muted-foreground">Credits complete.</p>
            ) : (
              <ul className="mt-4 divide-y text-sm">
                {levels.map((l) => {
                  const p = gpaPath(base, l.minGpa, remaining as number, top);
                  return (
                    <li key={l.label} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span>
                        {l.label} <span className="text-muted-foreground">(GPA {l.minGpa.toFixed(2)} or higher)</span>
                      </span>
                      <span className="tabular-nums">
                        {p.status === "invalid"
                          ? "—"
                          : p.status === "secure"
                            ? "Already secure"
                            : p.status === "out-of-reach"
                              ? `Out of reach: it would take a ${p.needed.toFixed(2)} GPA, above the scale's top`
                              : `Earn a ${p.needed.toFixed(2)} GPA over your last ${remaining} credits`}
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
        <summary className="cursor-pointer font-medium">Try a different goal GPA</summary>
        <div className="mt-3">
          <GpaPath base={base} top={top} />
        </div>
      </details>
    </div>
  );
}
