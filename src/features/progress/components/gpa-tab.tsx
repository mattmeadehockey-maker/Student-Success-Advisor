import Link from "next/link";
import { getSemesterGroups } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { honorLevels, honorsStatus } from "@/shared/gpa";
import { gpaPath } from "@/features/progress/lib/gpa-path";
import { GpaCard, type RangeData } from "@/features/progress/components/gpa-card";
import { gpaRange, projectSemester } from "@/features/progress/lib/gpa-range";
import { GpaPath } from "@/features/progress/components/gpa-path";
import { GpaCards } from "@/features/progress/components/gpa-cards";
import { HonorsNeeds } from "@/features/progress/components/honors-needs";
import { creditsLeft } from "@/features/progress/lib/honors-mixes";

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
  // The semester in progress is already in the cumulative GPA, so what is left starts after it.
  const remaining = creditsLeft(required, earned, gpa.latest?.result.credits ?? 0);
  // The grades a remaining class can earn: the scale's top five letters.
  const gradeLetters = [...ctx.scaleRows]
    .sort((a, b) => b.points - a.points)
    .slice(0, 5)
    .map((r) => r.letter);

  // The range only makes sense for the newest semester, which is the one still being graded.
  const projectable = ctx.scope === "this" && ctx.selected?.id === gpa.latest?.semesterId;
  const sem = projectable ? projectSemester(ctx.courses, ctx.scaleRows) : null;
  const rangeNow = sem ? gpaRange(sem, gpa.completed) : null;
  const status = honorsStatus(gpa.cumulative.gpa, levels);
  const rangeData: RangeData = {
    gpa: gpa.cumulative.gpa,
    range: rangeNow,
    goal: sem && rangeNow ? rangeNow.goal : gpa.latest ? gpa.atGoals.gpa : null,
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
        goalGpa={rangeNow ? rangeNow.goal : undefined}
        creditsEarned={gpa.creditsEarned}
        creditsRequired={required}
        capped={sem ? sem.capped : gpa.capped}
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
                <HonorsNeeds
                  rows={levels.map((l) => {
                    const p = gpaPath(base, l.minGpa, remaining as number, top);
                    return {
                      label: l.label,
                      minGpa: l.minGpa,
                      text:
                        p.status === "invalid"
                          ? "—"
                          : p.status === "secure"
                            ? "Already secure"
                            : p.status === "out-of-reach"
                              ? `Out of reach: it would take a ${p.needed.toFixed(2)} GPA, above the scale's top`
                              : `Earn a ${p.needed.toFixed(2)} GPA over your last ${remaining} credits`,
                    };
                  })}
                  levels={[...levels]}
                  base={{ credits: base.credits, qualityPoints: base.qualityPoints }}
                  scale={ctx.scaleRows}
                  gradeLetters={gradeLetters}
                  creditsLeft={remaining as number}
                />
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
