import Link from "next/link";
import { getSemesterGroups } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { honorLevels, honorsStatus } from "@/shared/gpa";
import { gpaPath } from "@/features/progress/lib/gpa-path";
import { GpaCard, type RangeData } from "@/features/progress/components/gpa-card";
import { gpaRange, projectSemester } from "@/features/progress/lib/gpa-range";
import { GpaPath } from "@/features/progress/components/gpa-path";
import { GpaCards } from "@/features/progress/components/gpa-cards";

const panel = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

/** Progress → GPA: where the cumulative GPA stands against honors lines, credits toward graduation, and what is still needed. */
export async function GpaTab({ ctx }: { ctx: StatisticsContext }) {
  const { student, gpa } = await getSemesterGroups();
  const levels = honorLevels(student.honorsCutoffs);
  const base = ctx.cumulative;
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;
  const required = student.creditsRequired;
  // The requirement counts graded and pass/fail credits together, so what's left is measured from credits earned.
  const earned = gpa.creditsEarned ?? base.credits;
  const remaining = required !== null ? Math.max(0, required - earned) : null;

  // The range only makes sense for the newest semester, which is the one still being graded.
  const projectable = ctx.scope === "this" && ctx.selected?.id === gpa.latest?.semesterId;
  const sem = projectable ? projectSemester(ctx.courses, ctx.scaleRows) : null;
  const status = honorsStatus(gpa.cumulative.gpa, levels);
  const rangeData: RangeData = {
    gpa: gpa.cumulative.gpa,
    range: sem ? gpaRange(sem, gpa.completed) : null,
    goal: gpa.latest ? gpa.atGoals.gpa : null,
    earned: status.earned?.label ?? null,
    next:
      status.next && gpa.cumulative.gpa !== null
        ? { label: status.next.label, gap: status.next.minGpa - gpa.cumulative.gpa }
        : null,
  };

  return (
    <div className="space-y-4">
      <GpaCards
        latest={gpa.latest}
        completed={gpa.completed}
        cumulative={gpa.cumulative}
        atGoals={gpa.atGoals}
        creditsEarned={gpa.creditsEarned}
        creditsRequired={required}
        capped={gpa.capped}
      />
      <GpaCard data={rangeData} levels={levels} />

      {levels.length > 0 && (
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
      )}

      <details className="rounded-[var(--radius-panel)] border bg-card px-6 py-4 text-sm shadow-[var(--shadow-box)]">
        <summary className="cursor-pointer font-medium">Try a different goal GPA</summary>
        <div className="mt-3">
          <GpaPath base={base} top={top} />
        </div>
      </details>
    </div>
  );
}
