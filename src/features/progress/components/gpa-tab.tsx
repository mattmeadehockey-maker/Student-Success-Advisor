import Link from "next/link";
import { Panel } from "@/shared/components/panel";
import { getSemesterGroups, type SemesterCourseCard } from "@/shared/data/courses";
import type { StatisticsContext } from "@/shared/data/statistics";
import { gpaLines, pointsFor } from "@/shared/gpa";
import { currentGrade, isPassTarget } from "@/shared/grades";
import { formatPercent } from "@/shared/lib/format";
import { GpaLines } from "@/features/progress/components/gpa-lines";
import { GpaScale } from "@/features/progress/components/gpa-scale";
import { LetterWhatIf, type WhatIfRowCourse } from "@/features/progress/components/letter-what-if";
import { closestEdge, lineStatus, scaleDomain, type Edge } from "@/features/progress/lib/gpa-insight";
import { gpaRange, projectSemester, type SemesterRange } from "@/features/progress/lib/gpa-range";
import { creditsLeft } from "@/features/progress/lib/honors-mixes";
import { UseMark } from "@/shared/usage/use-mark";

const two = (n: number) => n.toFixed(2);
const credits = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

const LEFT_OUT: Record<SemesterRange["leftOut"][number]["reason"], string> = {
  "pass-fail": "pass/fail",
  "no-credits": "no credits set",
  "no-grade": "no grade yet",
  "not-a-letter": "its grade isn't a letter",
};

/** "an A-", "a B+": the article that reads right before a letter. */
const withArticle = (letter: string) => (/^[AEF]/i.test(letter) ? `an ${letter}` : `a ${letter}`);

function watchText(e: Edge) {
  if (e.gap < 0.1)
    return e.side === "above"
      ? `it's sitting right on the ${e.letter} cutoff, so one weak score could cost a letter.`
      : `it's a hair short of ${withArticle(e.letter)}.`;
  return e.side === "above"
    ? `it's ${e.gap.toFixed(1)}% above the ${e.letter} cutoff, so a rough week could cost a letter.`
    : `it's ${e.gap.toFixed(1)}% short of ${withArticle(e.letter)}.`;
}

/**
 * Gradebook → GPA: one verdict sentence, one scale (now, likely, range, goals and the GPA lines), the GPA lines with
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
  const semesterName = gpa.latest?.name ?? "this semester";

  const cumNow = gpa.cumulative.gpa;
  const cumLikely = cum?.likely ?? cumNow;
  const semLikely = semOnly?.likely ?? gpa.latest?.result.gpa ?? null;
  const hasEarlier = gpa.completed.credits > 0;

  const edge = inProgress
    ? closestEdge(
        ctx.courses
          .filter((c) => !isPassTarget(c.targetGrade) && !c.final)
          .map((c) => ({
            code: c.code,
            percent: currentGrade(c.input).percent,
            credits: c.gradedCredits,
            scale: c.input.scale,
          })),
      )
    : null;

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

  const domain = scaleDomain(
    [cumNow, cum?.likely ?? null, cum?.low ?? null, cum?.high ?? null, cum?.goal ?? null],
    lines.filter((l) => l.scope !== "semester").map((l) => l.minGpa),
    top,
  );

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

  const notCounted = sem
    ? [...sem.leftOut.map((c) => `${c.code} (${LEFT_OUT[c.reason]})`), ...sem.noGoal.map((c) => `${c} has no goal yet`)]
    : [];

  return (
    <>
      <UseMark feature="gpa" />
      <div className="space-y-4">
        <Panel aria-label="Your GPA">
          {cumNow === null ? (
            <p className="text-lg">
              {ctx.courses.length === 0
                ? "No GPA yet. It shows here once you have a course with a grade."
                : "No GPA yet. It shows here once a course has a grade and its credits are set."}{" "}
              <Link
                href={ctx.courses.length === 0 ? "/settings/uploads" : `/settings/courses/${ctx.courses[0].id}`}
                className="text-primary hover:underline"
              >
                {ctx.courses.length === 0 ? "Upload a syllabus" : "Set credits"}
              </Link>
            </p>
          ) : (
            <p className="max-w-4xl text-xl leading-snug tracking-tight sm:text-2xl">
              {sem && semLikely !== null && cumLikely !== null ? (
                hasEarlier ? (
                  <>
                    You&apos;re on pace for a <b className="font-semibold">{two(semLikely)}</b> in {semesterName},
                    taking your cumulative GPA to <b className="font-semibold">{two(cumLikely)}</b>
                    {cumNow !== cumLikely ? <> (it&apos;s {two(cumNow)} at today&apos;s grades)</> : null}.
                  </>
                ) : (
                  <>
                    You&apos;re on pace for a <b className="font-semibold">{two(semLikely)}</b> GPA in {semesterName}.
                  </>
                )
              ) : (
                <>
                  Your cumulative GPA is <b className="font-semibold">{two(cumNow)}</b>.
                </>
              )}{" "}
              {edge && (
                <>
                  <span className="font-semibold">{edge.code}</span> is the one to watch: {watchText(edge)}
                </>
              )}
            </p>
          )}
          {notCounted.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Not counted: {notCounted.join(", ")}.</p>
          )}
          {cumNow !== null && (
            <GpaScale
              f={{
                ...domain,
                now: cumNow,
                likely: cum?.likely ?? null,
                low: cum?.low ?? null,
                high: cum?.high ?? null,
                goal: cum?.goal ?? null,
              }}
              lines={lines}
            />
          )}
          {cum && (
            <p className="mt-3 text-xs text-muted-foreground">
              Likely assumes the work still to come scores like your usual; the range runs from your lowest score so far
              to 100% on everything left. Goals counts each course at its goal letter.
            </p>
          )}
        </Panel>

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

        {whatIf.length > 0 && (
          <Panel aria-label="Try different letters">
            <LetterWhatIf courses={whatIf} letters={letters} rows={rows} before={before} />
          </Panel>
        )}

        <p className="max-w-3xl text-xs text-muted-foreground">
          Credit-weighted; finished courses use their transcript grade, and pass/fail courses never count.{" "}
          <Link href="/settings/grading" className="underline underline-offset-4">
            Grades &amp; GPA settings
          </Link>
        </p>
      </div>
    </>
  );
}
