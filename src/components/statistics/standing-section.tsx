import Link from "next/link";
import { CourseDot } from "@/components/course-chip";
import { StandingBadge } from "@/components/grades/standing-badge";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getStatisticsContext } from "@/lib/data/statistics";
import { computeStanding, type Consistency, type Momentum, type StandingRow } from "@/lib/stats/standing";
import { cn } from "@/lib/utils";
import { StatBox } from "./stat-box";

const MOMENTUM: Record<Momentum, { label: string; className: string; note: string }> = {
  rising: {
    label: "Rising",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    note: "Your last 3 scores average higher than the course so far.",
  },
  flat: {
    label: "Flat",
    className: "bg-muted text-muted-foreground",
    note: "Your last 3 scores are close to your average for the course.",
  },
  slipping: {
    label: "Slipping",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    note: "Your last 3 scores average lower than the course so far.",
  },
};

const CONSISTENCY: Record<Consistency, { label: string; className: string; note: string }> = {
  steady: {
    label: "Steady",
    className: "bg-muted text-muted-foreground",
    note: "Your scores in this course are close together.",
  },
  "up-and-down": {
    label: "Up-and-down",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    note: "Your scores in this course vary a lot from one to the next.",
  },
};

const pct = (n: number) => `${Math.round(n)}%`;
const pts = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)} pts`;

function Bar({ graded, pending }: { graded: number; pending: number }) {
  return (
    <div className="flex min-w-28 items-center gap-2">
      <div
        className="flex h-2 w-20 shrink-0 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${pct(graded)} of the final grade is graded${pending > 0 ? `, ${pct(pending)} more is waiting on a grade` : ""}`}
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

const DASH = <span className="text-muted-foreground">—</span>;

/** Points to the next letter. */
function PointsToNext({ row }: { row: StandingRow }) {
  if (row.percent === null || row.gapToNext === null || !row.nextLetter) return DASH;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {pts(row.gapToNext)} to {row.nextLetter}
    </span>
  );
}

/** Points above the line for dropping a letter (or failing, for a Pass / Fail course). */
function PointsBeforeDrop({ row }: { row: StandingRow }) {
  if (row.percent === null || row.cushion === null) return DASH;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {row.passFail
        ? `${pts(row.cushion)} above failing`
        : `${pts(row.cushion)}${row.lowerLetter ? ` before ${row.lowerLetter}` : ""}`}
    </span>
  );
}

function CourseRow({ row }: { row: StandingRow }) {
  return (
    <TableRow>
      <TableCell className="min-w-40 max-w-48 whitespace-normal">
        <Link
          href={`/courses/${row.courseId}`}
          className="inline-flex items-center gap-2 font-bold hover:text-primary hover:underline"
        >
          <CourseDot color={row.color} />
          {row.name}
        </Link>
      </TableCell>
      <TableCell>
        {row.percent === null ? (
          <StandingBadge standing={row.standing} />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular-nums">
              {row.letter} · {row.percent.toFixed(1)}%
            </span>
            <StandingBadge standing={row.standing} />
          </div>
        )}
      </TableCell>
      <TableCell>
        <Bar graded={row.gradedShare} pending={row.pendingShare} />
      </TableCell>
      <TableCell className="min-w-36 max-w-56 whitespace-normal">
        {row.unposted.length === 0 ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <ul className="space-y-0.5">
            {row.unposted.map((u) => (
              <li key={u.name}>
                {u.name} {pct(u.share)} <span className="text-muted-foreground">not posted</span>
              </li>
            ))}
          </ul>
        )}
      </TableCell>
      <TableCell className="tabular-nums">
        {row.pendingShare > 0 ? pct(row.pendingShare) : <span className="text-muted-foreground">—</span>}
      </TableCell>
      <TableCell>
        <PointsToNext row={row} />
      </TableCell>
      <TableCell>
        <PointsBeforeDrop row={row} />
      </TableCell>
      <TableCell>
        {row.momentum ? (
          <Badge className={cn(MOMENTUM[row.momentum.kind].className)} title={MOMENTUM[row.momentum.kind].note}>
            {MOMENTUM[row.momentum.kind].label}
          </Badge>
        ) : (
          <span className="text-muted-foreground" title="This needs at least 5 graded scores.">
            —
          </span>
        )}
      </TableCell>
      <TableCell>
        {row.consistency ? (
          <Badge
            className={cn(CONSISTENCY[row.consistency.kind].className)}
            title={CONSISTENCY[row.consistency.kind].note}
          >
            {CONSISTENCY[row.consistency.kind].label}
          </Badge>
        ) : (
          <span className="text-muted-foreground" title="This needs at least 5 graded scores.">
            —
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Section 1: one table, one row per course, showing how much of each grade is real. */
export async function StandingSection({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const standing = computeStanding(ctx.courses, { timeZone: ctx.timeZone, semesterStart: ctx.semesterStart });

  if (standing.rows.length === 0) {
    return (
      <StatBox
        wide
        id="grade-status"
        title="Grade status by class"
        subtitle="Grade, how much of it is in, and how close the next letter is"
        sampleSize={0}
        emptyMessage="No courses in this semester yet"
        link={{ href: "/courses", label: "Add a course" }}
      />
    );
  }

  return (
    <StatBox
      wide
      id="grade-status"
      title="Grade status by class"
      subtitle="Grade, how much of it is in, and how close the next letter is"
      sampleSize={ctx.scoredCount}
      takeaway={standing.takeaway ?? undefined}
      link={{ href: "/courses", label: "Open your courses" }}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Course</TableHead>
            <TableHead>Grade now</TableHead>
            <TableHead title="Share of the final grade that already has a grade">Graded so far</TableHead>
            <TableHead title="Parts of the grade that count but have no scores yet">Not posted yet</TableHead>
            <TableHead title="Share of the final grade that is turned in but not graded yet">
              Waiting to be graded
            </TableHead>
            <TableHead title="Points from your grade to the next letter's cutoff">Points to next letter</TableHead>
            <TableHead title="How far your grade could fall before it drops to the letter below">
              Points before dropping a letter
            </TableHead>
            <TableHead title="Your last 3 scores compared with your average across all your scores in that class">
              Recent direction
            </TableHead>
            <TableHead title="How far apart your scores in a course are">Score consistency</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {standing.rows.map((row) => (
            <CourseRow key={row.courseId} row={row} />
          ))}
        </TableBody>
        {standing.total && (
          <TableFooter>
            <TableRow>
              <TableCell className="font-bold">All courses</TableCell>
              <TableCell />
              <TableCell>
                <Bar graded={standing.total.gradedShare} pending={standing.total.pendingShare} />
              </TableCell>
              <TableCell />
              <TableCell className="tabular-nums">
                {standing.total.pendingShare > 0 ? pct(standing.total.pendingShare) : "—"}
              </TableCell>
              <TableCell colSpan={4} className="text-xs text-muted-foreground">
                Each course counts the same, whatever its credits.
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </StatBox>
  );
}
