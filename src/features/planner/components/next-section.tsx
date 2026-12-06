import Link from "next/link";
import { Badge } from "@/shared/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { getStatisticsContext } from "@/shared/data/statistics";
import { focusRanking, safetyNets, topPriority, type KeepStatus, type Realism } from "@/features/planner/lib/next";
import { computeStanding } from "@/features/home/lib/standing";
import { cn } from "@/shared/lib/utils";
import { CourseLink, pct } from "@/features/insights/components/driver-parts";
import { StatBox } from "@/shared/components/stat-box";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";

const REALISM: Record<Realism, { label: string; className: string; note: string }> = {
  within: {
    label: "Within reach",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    note: "The average needed is at or just above what you've been scoring.",
  },
  stretch: {
    label: "Stretch",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    note: "You would need to score a few points above your recent average.",
  },
  unlikely: {
    label: "Unlikely",
    className: "bg-red-500/10 text-red-700 dark:text-red-400",
    note: "The average needed is well above what you've been scoring.",
  },
  safe: {
    label: "Safe",
    className: "bg-muted text-muted-foreground",
    note: "You're already at the top letter, or the pass is already secured.",
  },
};

const KEEP: Record<KeepStatus, { label: string; className: string; note: string }> = {
  locked: {
    label: "Can't drop",
    className: "bg-muted text-muted-foreground",
    note: "Even a zero on everything left would not lower this.",
  },
  safe: {
    label: "Safe",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    note: "What it takes is well below what you've been scoring.",
  },
  watch: {
    label: "Keep an eye on it",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    note: "What it takes is close to what you've been scoring.",
  },
  "at-risk": {
    label: "At risk",
    className: "bg-red-500/10 text-red-700 dark:text-red-400",
    note: "What it takes is above what you've been scoring.",
  },
};

const gain = (n: number) => `+${n.toFixed(2)}`;
const loss = (n: number) => `\u2212${Math.abs(n).toFixed(2)}`;

/** Section 5: where effort pays off most, and what different results would do to the GPA. */
export async function NextSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };
  const focus = focusRanking(ctx.courses, ctx.scaleRows, scored);
  const nets = safetyNets(ctx.courses, scored);
  // The same pick as Home's Do this card.
  const first = topPriority(focus);
  const graded = new Map(computeStanding(ctx.courses, scored).rows.map((r) => [r.courseId, r.gradedShare]));

  return (
    <>
      <StatBox
        wide
        id="next-letter"
        title="Points needed for the next letter"
        subtitle="What it takes to move up a letter, what it takes to hold the one you have, and what each would do to your GPA. Pass / Fail courses show what it takes to stay passing."
        sampleSize={focus.sample}
        detailOpen
        emptyMessage="Nothing to rank yet"
        emptyHint={`This needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores in courses with a letter target or a pass line; there ${focus.sample === 1 ? "is" : "are"} ${focus.sample} so far.`}
        takeaway={focus.takeaway ?? undefined}
        link={{ href: "/planner/semester", label: "See your plan for the semester" }}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Grade now</TableHead>
              <TableHead title="The next letter, how far away it is, and the average you'd need on all the work still to come to finish there">
                Next letter
              </TableHead>
              <TableHead title="The lowest average on the work still to come that still finishes at your current letter (or a pass)">
                To keep what you have
              </TableHead>
              <TableHead title="How likely the next letter is, based on what you've been scoring lately">
                Outlook
              </TableHead>
              <TableHead title="How much your semester GPA changes if this course finishes one letter higher (gain) or one letter lower (loss)">
                Possible GPA Gain / Loss
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {focus.rows.map((r) => (
              <TableRow key={r.courseId}>
                <TableCell>
                  <Link
                    href={`/courses/${r.courseId}?tab=plan`}
                    className="inline-flex items-center gap-2 font-bold hover:text-primary hover:underline"
                    title="Open this course's summary and plan"
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                    {r.code}
                  </Link>
                  {first?.courseId === r.courseId && (
                    <Badge className="ml-2 bg-accent text-accent-foreground" title="The same course as Do this on Home">
                      Do this first
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal tabular-nums">
                  {r.letter} · {r.percent.toFixed(1)}%
                  {graded.has(r.courseId) && (
                    <span className="block text-xs text-muted-foreground">
                      {Math.round(graded.get(r.courseId)!)}% of the grade is in
                    </span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal tabular-nums">
                  {r.passFail ? (
                    <>
                      Pass / Fail
                      <span className="block text-xs text-muted-foreground">Passing line {pct(r.passLine!)}</span>
                    </>
                  ) : r.nextLetter === null ? (
                    <span className="text-muted-foreground">Top letter</span>
                  ) : (
                    <>
                      {r.nextLetter}{" "}
                      {r.gapToNext !== null && (
                        <span className="text-muted-foreground">in {r.gapToNext.toFixed(1)} pts</span>
                      )}
                      <span className="block text-xs">
                        {r.needed === null ? (
                          <span className="text-muted-foreground">No work left</span>
                        ) : r.needed > 100 ? (
                          <span className="text-muted-foreground">Out of reach</span>
                        ) : (
                          <>Needs {pct(Math.max(r.needed, 0))} on the rest</>
                        )}
                      </span>
                    </>
                  )}
                  {r.recent !== null && !r.passFail && r.nextLetter !== null && r.needed !== null && (
                    <span className="block text-xs text-muted-foreground">
                      You&apos;ve been scoring {pct(r.recent)} on this kind of work
                    </span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal tabular-nums">
                  {r.keepStatus === null ? (
                    <span className="text-muted-foreground">
                      {r.lowerLetter === null && !r.passFail ? "—" : "No work left"}
                    </span>
                  ) : r.keepStatus === "locked" ? (
                    <Badge className={cn(KEEP.locked.className)} title={KEEP.locked.note}>
                      {KEEP.locked.label}
                    </Badge>
                  ) : (
                    <>
                      <span className="block">
                        At least {pct(Math.max(r.keepNeeded ?? 0, 0))}
                        <span className="text-muted-foreground">
                          {r.passFail ? " to stay passing" : ` or you drop to ${r.lowerLetter}`}
                        </span>
                      </span>
                      <Badge className={cn("mt-1", KEEP[r.keepStatus].className)} title={KEEP[r.keepStatus].note}>
                        {KEEP[r.keepStatus].label}
                      </Badge>
                    </>
                  )}
                </TableCell>
                <TableCell>
                  {r.realism ? (
                    <Badge className={cn(REALISM[r.realism].className)} title={REALISM[r.realism].note}>
                      {REALISM[r.realism].label}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="whitespace-normal tabular-nums">
                  {r.passFail ? (
                    <span className="text-xs text-muted-foreground">Not in your GPA</span>
                  ) : r.gain === null && r.loss === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <>
                      {r.gain !== null && (
                        <span className="text-emerald-700 dark:text-emerald-400">{gain(r.gain)}</span>
                      )}
                      {r.gain !== null && r.loss !== null && <span className="text-muted-foreground"> / </span>}
                      {r.loss !== null && <span className="text-red-700 dark:text-red-400">{loss(r.loss)}</span>}
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </StatBox>

      <StatBox
        wide
        id="dropped-scores"
        title="Dropped scores"
        subtitle="What a drop-lowest rule means for your next score"
        sampleSize={nets.sample}
        emptyMessage="No dropped scores yet"
        emptyHint={`This needs a category whose drop-lowest rule has already dropped a score, and at least ${CONFIDENCE_THRESHOLDS.low} graded scores in its course.`}
        takeaway={nets.takeaway ?? undefined}
      >
        <ul className="space-y-3">
          {nets.nets.map((n) => (
            <li key={`${n.courseId}-${n.categoryName}`} className="space-y-1">
              <p>
                <CourseLink courseId={n.courseId} code={n.code} color={n.color} />{" "}
                <span className="text-muted-foreground">· {n.categoryName}</span>
              </p>
              <p>{n.message}</p>
            </li>
          ))}
        </ul>
      </StatBox>
    </>
  );
}
