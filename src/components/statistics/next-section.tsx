import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getStatisticsContext } from "@/lib/data/statistics";
import { focusRanking, gpaSensitivity, safetyNets, type Realism } from "@/lib/stats/next";
import { cn } from "@/lib/utils";
import { CourseLink, pct } from "./driver-parts";
import { GpaPath } from "./gpa-path";
import { StatBox } from "./stat-box";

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
    note: "You're already at the top letter. The number shows what you need to keep it.",
  },
};

const gain = (n: number) => `+${n.toFixed(2)}`;

/** Section 5: where effort pays off most, and what different results would do to the GPA. */
export async function NextSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const scored = { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart };
  const focus = focusRanking(ctx.courses, ctx.scaleRows, scored);
  const nets = safetyNets(ctx.courses, scored);
  const sens = gpaSensitivity(ctx.courses, ctx.scaleRows, scored);
  const top = Math.max(...ctx.scaleRows.map((r) => r.points), 0) || 4;

  return (
    <>
      <StatBox
        wide
        id="next-letter"
        title="Points needed for the next letter"
        subtitle="Courses ranked by where effort is most likely to move a letter"
        sampleSize={focus.sample}
        emptyMessage="Nothing to rank yet"
        emptyHint="This needs graded work in at least one course that has a letter target."
        takeaway={focus.takeaway ?? undefined}
        link={{ href: "/plan?tab=week", label: "See your weekly workload in Plan" }}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Grade now</TableHead>
              <TableHead>Next letter</TableHead>
              <TableHead title="Points from your current grade to the next letter's cutoff">Gap</TableHead>
              <TableHead title="The average you'd need on all the remaining work to finish at the next letter">
                Needed
              </TableHead>
              <TableHead title="Your recent average: your last 3 scores in the kinds of work still to come">
                Recent avg
              </TableHead>
              <TableHead>Outlook</TableHead>
              <TableHead title="Semester GPA gained by finishing one letter higher">GPA gain</TableHead>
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
                </TableCell>
                <TableCell className="tabular-nums">
                  {r.letter} · {r.percent.toFixed(1)}%
                </TableCell>
                <TableCell>{r.nextLetter ?? <span className="text-muted-foreground">Top letter</span>}</TableCell>
                <TableCell className="tabular-nums">
                  {r.gapToNext === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    `${r.gapToNext.toFixed(1)} pts`
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {r.realism === "safe" ? (
                    r.keepNeeded === null ? (
                      <span className="text-muted-foreground">No work left</span>
                    ) : (
                      <span>
                        {pct(Math.max(r.keepNeeded, 0))} <span className="text-muted-foreground">to keep it</span>
                      </span>
                    )
                  ) : r.realism === null ? (
                    <span className="text-muted-foreground">No work left</span>
                  ) : r.needed === null || r.needed > 100 ? (
                    <span className="text-muted-foreground">Out of reach</span>
                  ) : (
                    pct(Math.max(r.needed, 0))
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {r.recent === null ? <span className="text-muted-foreground">—</span> : pct(r.recent)}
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
                <TableCell className="tabular-nums">
                  {r.gain === null ? <span className="text-muted-foreground">—</span> : gain(r.gain)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </StatBox>

      <StatBox
        className="md:col-span-2 xl:col-span-1"
        id="dropped-scores"
        title="Dropped scores"
        subtitle="What a drop-lowest rule means for your next score"
        sampleSize={nets.sample}
        emptyMessage="No dropped scores yet"
        emptyHint="A course with a drop-lowest rule and enough graded work to drop a score shows here."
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

      <StatBox
        className="md:col-span-2 xl:col-span-2"
        id="gpa-what-if"
        title="GPA if a grade changes"
        subtitle="Your semester GPA if each course finishes a letter lower or higher"
        sampleSize={sens.sample}
        emptyMessage="No semester GPA yet"
        emptyHint="This needs a graded course with credits and at least 5 graded scores."
        takeaway={sens.takeaway ?? undefined}
        link={{ href: "/settings/grading", label: "Grade scale & GPA settings" }}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Now</TableHead>
              <TableHead>One letter lower</TableHead>
              <TableHead>One letter higher</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sens.rows.map((r) => (
              <TableRow key={r.courseId}>
                <TableCell>
                  <CourseLink courseId={r.courseId} code={r.code} color={r.color} />{" "}
                  <span className="text-xs text-muted-foreground">{r.credits} cr</span>
                </TableCell>
                <TableCell className="tabular-nums">
                  {r.letter} · {sens.gpa!.toFixed(2)}
                </TableCell>
                {[r.lower, r.higher].map((s, i) => (
                  <TableCell key={i} className="tabular-nums">
                    {s ? (
                      <span>
                        {s.letter} · {s.gpa.toFixed(2)}{" "}
                        <span
                          className={
                            s.delta < 0 ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"
                          }
                        >
                          ({s.delta < 0 ? "−" : "+"}
                          {Math.abs(s.delta).toFixed(2)})
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </StatBox>

      <StatBox
        wide
        id="gpa-goal"
        title="Path to your GPA goal"
        subtitle="The term GPA you would need to reach a target cumulative GPA"
        sampleSize={ctx.scoredCount}
        takeaway={undefined}
        link={{ href: "/courses", label: "See your GPA on the Dashboard" }}
      >
        <GpaPath base={ctx.cumulative} top={top} />
      </StatBox>
    </>
  );
}
