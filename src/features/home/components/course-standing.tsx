import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { CourseDot } from "@/shared/components/course-chip";
import { StandingBadge } from "@/shared/components/standing-badge";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/shared/ui/table";
import { computeStanding, type StandingRow } from "@/features/home/lib/standing";
import { SectionHeader } from "@/shared/components/section-header";

const pct = (n: number) => `${Math.round(n)}%`;
// A gap that rounds to 0.0 but isn't zero (86.98% against an 87% cutoff) reads as "under 0.1 pts", not "0.0 pts".
const pts = (n: number) => (n > 0 && n < 0.05 ? "under 0.1 pts" : `${(Math.round(n * 10) / 10).toFixed(1)} pts`);
const DASH = <span className="text-muted-foreground">—</span>;

/** How much of the final grade is graded (solid) and turned in but waiting on a grade (light). */
function GradedBar({ graded, pending }: { graded: number; pending: number }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="flex h-2 w-16 shrink-0 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${pct(graded)} of the final grade is graded${pending > 0 ? `, ${pct(pending)} more is waiting for a score` : ""}`}
      >
        <div className="h-full bg-primary" style={{ width: `${Math.min(graded, 100)}%` }} />
        {pending > 0 && (
          <div className="h-full bg-primary/35" style={{ width: `${Math.min(pending, 100 - graded)}%` }} />
        )}
      </div>
      <span className="tabular-nums">{pct(graded)}</span>
    </div>
  );
}

/** Distance to the next letter up, and under it how far the grade can fall before it drops a letter. */
function LetterDistance({ row }: { row: StandingRow }) {
  if (row.percent === null) return DASH;
  const up =
    row.gapToNext !== null && row.nextLetter ? (
      <span className="tabular-nums">
        {pts(row.gapToNext)} to {row.nextLetter}
      </span>
    ) : row.passFail ? (
      <span>Pass / Fail</span>
    ) : (
      <span>Top letter</span>
    );
  const down =
    row.cushion === null
      ? null
      : row.passFail
        ? `${pts(row.cushion)} above failing`
        : `${pts(row.cushion)}${row.lowerLetter ? ` before ${row.lowerLetter}` : ""}`;
  return (
    <div className="flex flex-col">
      {up}
      {down && <span className="text-xs text-muted-foreground tabular-nums">{down}</span>}
    </div>
  );
}

/**
 * Home's "Course standing": one row per course with its grade, how much of it is graded, what is waiting for a score
 * and how far the next letter is. The numbers come from the standing calculation (features/home/lib/standing.ts),
 * which reads the grade engine; nothing is re-derived here.
 */
export async function CourseStanding({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = computeStanding(ctx.courses, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });
  if (standing.rows.length === 0) return null;
  return (
    <section id="course-standing" aria-labelledby="course-standing-title" className="scroll-mt-16">
      <SectionHeader id="course-standing-title" title="Course standing" className="mb-2" />
      {standing.takeaway && <p className="mb-2 text-sm text-muted-foreground">{standing.takeaway}</p>}
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Course</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead title="Share of the final grade that already has a score">Graded so far</TableHead>
              <TableHead title="Share of the final grade that is turned in but has no score yet">
                Waiting for a score
              </TableHead>
              <TableHead title="Points from your grade to the next letter's cutoff, and how far it can fall before it drops a letter">
                Next letter
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {standing.rows.map((row) => (
              <TableRow key={row.courseId}>
                <TableCell className="min-w-40 whitespace-normal">
                  <Link
                    href={`/courses/${row.courseId}`}
                    className="inline-flex min-w-0 items-center gap-2 font-bold hover:text-primary hover:underline"
                  >
                    <CourseDot color={row.color} />
                    <span className="min-w-0 break-words">{row.code}</span>
                  </Link>
                  {row.name !== row.code && <div className="text-xs text-muted-foreground">{row.name}</div>}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {row.percent !== null && (
                      <span className="tabular-nums">
                        {row.percent.toFixed(1)}% {row.letter}
                      </span>
                    )}
                    <StandingBadge standing={row.standing} />
                  </div>
                </TableCell>
                <TableCell>
                  <GradedBar graded={row.gradedShare} pending={row.pendingShare} />
                </TableCell>
                <TableCell className="tabular-nums">{row.pendingShare > 0 ? pct(row.pendingShare) : DASH}</TableCell>
                <TableCell className="whitespace-normal">
                  <LetterDistance row={row} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          {standing.total && (
            <TableFooter>
              <TableRow>
                <TableCell className="font-bold">All courses</TableCell>
                <TableCell />
                <TableCell>
                  <GradedBar graded={standing.total.gradedShare} pending={standing.total.pendingShare} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {standing.total.pendingShare > 0 ? pct(standing.total.pendingShare) : DASH}
                </TableCell>
                <TableCell className="text-xs whitespace-normal text-muted-foreground">
                  Each course counts the same, whatever its credits.
                </TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </section>
  );
}

export function CourseStandingSkeleton() {
  return <StatBoxSkeleton />;
}
