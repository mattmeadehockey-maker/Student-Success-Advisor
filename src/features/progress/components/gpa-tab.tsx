import Link from "next/link";
import { Panel } from "@/shared/components/panel";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { gpaLines, pointsFor } from "@/shared/gpa";
import { isPassTarget } from "@/shared/grades";
import { formatPercent } from "@/shared/lib/format";
import { GpaLines } from "@/features/progress/components/gpa-lines";

import { LetterWhatIf, type WhatIfRowCourse } from "@/features/progress/components/letter-what-if";
import { lineStatus } from "@/features/progress/lib/gpa-insight";
import { gpaRange, projectSemester } from "@/features/progress/lib/gpa-range";
import { creditsLeft } from "@/features/progress/lib/honors-mixes";
import { UseMark } from "@/shared/usage/use-mark";

const credits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Gradebook → GPA: the GPA lines with
 * what each takes, a letter what-if for the semester in progress, and credits toward graduation.
 */
export async function GpaTab({ ctx }: { ctx: StatisticsContext }) {
  const { student, groups, gpa } = await getSemesterGroups();
  const rows = ctx.scaleRows;
  const top = Math.max(...rows.map((r) => r.points), 0) || 4;
  const lines = gpaLines(student.honorsCutoffs);

  // The range, the verdict's projection and the what-if only make sense for the newest semester, still being graded.
  const inProgress = ctx.scope === "this" && ctx.selected?.id === gpa.latest?.semesterId;
  const sem = inProgress ? projectSemester(ctx.courses, rows) : null;
  const cum = sem ? gpaRange(sem, gpa.completed) : null;
  const semOnly = sem ? gpaRange(sem) : null;

  const cumNow = gpa.cumulative.gpa;
  const cumLikely = cum?.likely ?? cumNow;
  const semLikely = semOnly?.likely ?? gpa.latest?.result.gpa ?? null;

  // Lines: what each takes, measured with the likely finish while the semester is graded.
  const required = student.creditsRequired;
  const earned = gpa.creditsEarned ?? ctx.cumulative.credits;
  const left = creditsLeft(required, earned, gpa.latest?.result.credits ?? 0);
  const shown = lines.map((line) => ({
    line,
    status: lineStatus(line, {
      cumulative: cumLikely,
      semester: semLikely,
      semesterHigh: semOnly?.high ?? null,
      base: ctx.cumulative,
      creditsLeft: left,
      top,
    }),
  }));

  // The what-if: the newest semester's letter-graded courses, each starting at where it is likely to finish.
  const newestCards = (groups.find((g) => g.semester.id === gpa.latest?.semesterId)?.cards ??
    []) as SemesterCourseCard[];
  const whatIf: WhatIfRowCourse[] = inProgress
    ? newestCards
        .filter((c) => !isPassTarget(c.targetGrade) && (c.gradedCredits ?? 0) > 0 && !c.final)
        .map((c) => ({
          id: c.id,
          code: c.code,
          color: c.color,
          credits: c.gradedCredits as number,
          likely: c.pace.letter ?? c.current.letter,
          percentText: formatPercent(c.current.percent),
        }))
    : [];
  // A finished course in the newest semester keeps its transcript grade: it counts in "before", not as a choice.
  const before = { credits: gpa.completed.credits, qualityPoints: gpa.completed.qualityPoints };
  for (const c of newestCards) {
    if (!c.final?.grade || isPassTarget(c.targetGrade)) continue;
    const p = pointsFor(rows, c.final.grade);
    if (p !== null && c.final.credits > 0) {
      before.credits += c.final.credits;
      before.qualityPoints += p * c.final.credits;
    }
  }
  const letters = [...rows]
    .sort((a, b) => b.points - a.points)
    .slice(0, 6)
    .map((r) => r.letter);

  return (
    <>
      <UseMark feature="gpa" />
      <div className="space-y-4">
        {whatIf.length > 0 && (
          <Panel aria-label="Try different letters">
            <LetterWhatIf courses={whatIf} letters={letters} rows={rows} before={before} />
          </Panel>
        )}

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel aria-labelledby="gpa-lines">
            <h2 id="gpa-lines" className="label-caps">
              Your GPA lines
            </h2>
            <GpaLines shown={shown} all={lines} />
          </Panel>
          <Panel aria-labelledby="gpa-credits">
            <h2 id="gpa-credits" className="label-caps">
              Credits toward graduation
            </h2>
            <div className="figure mt-2 text-4xl">
              {credits(earned)}
              {required !== null && (
                <span className="ml-2 text-lg font-normal text-muted-foreground">/ {credits(required)}</span>
              )}
            </div>
            {required !== null && required > 0 ? (
              <>
                <div
                  className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={`${credits(earned)} of ${credits(required)} credits earned`}
                >
                  <div
                    className="h-full bg-primary/80"
                    style={{ width: `${Math.min(100, (earned / required) * 100)}%` }}
                  />
                  <div
                    className="h-full bg-primary/30"
                    style={{ width: `${Math.min(100, ((gpa.latest?.result.credits ?? 0) / required) * 100)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {credits(earned)} earned · {credits(gpa.latest?.result.credits ?? 0)} in progress
                  {left !== null && ` · ${credits(left)} to go`}
                </p>
              </>
            ) : (
              <p className="mt-2 text-xs">
                <Link href="/settings/grading" className="text-primary hover:underline">
                  Set your credits to graduate
                </Link>
              </p>
            )}
          </Panel>
        </div>

        <p className="max-w-3xl text-xs text-muted-foreground">
          Credit-weighted; finished courses use their transcript grade, and pass/fail courses never count.{" "}
          <Link href="/settings/grading" className="underline underline-offset-4">
            Grades and GPA settings
          </Link>
        </p>
      </div>
    </>
  );
}
