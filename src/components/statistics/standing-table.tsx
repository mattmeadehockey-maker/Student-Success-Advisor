"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { CourseDot } from "@/components/course-chip";
import { StandingBadge } from "@/components/grades/standing-badge";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Consistency, Momentum, StandingRow } from "@/lib/stats/standing";
import { cn } from "@/lib/utils";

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
    <div className="flex items-center gap-2">
      <div
        className="flex h-2 w-16 shrink-0 overflow-hidden rounded-full bg-muted"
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
    <span className="tabular-nums">
      {pts(row.gapToNext)} to {row.nextLetter}
    </span>
  );
}

/** Points above the line for dropping a letter (or failing, for a Pass / Fail course). */
function PointsBeforeDrop({ row }: { row: StandingRow }) {
  if (row.percent === null || row.cushion === null) return DASH;
  return (
    <span className="tabular-nums">
      {row.passFail
        ? `${pts(row.cushion)} above failing`
        : `${pts(row.cushion)}${row.lowerLetter ? ` before ${row.lowerLetter}` : ""}`}
    </span>
  );
}

function MomentumBadge({ row }: { row: StandingRow }) {
  return row.momentum ? (
    <Badge className={cn(MOMENTUM[row.momentum.kind].className)} title={MOMENTUM[row.momentum.kind].note}>
      {MOMENTUM[row.momentum.kind].label}
    </Badge>
  ) : (
    <span className="text-muted-foreground" title="This needs at least 5 graded scores.">
      —
    </span>
  );
}

function ConsistencyBadge({ row }: { row: StandingRow }) {
  return row.consistency ? (
    <Badge className={cn(CONSISTENCY[row.consistency.kind].className)} title={CONSISTENCY[row.consistency.kind].note}>
      {CONSISTENCY[row.consistency.kind].label}
    </Badge>
  ) : (
    <span className="text-muted-foreground" title="This needs at least 5 graded scores.">
      —
    </span>
  );
}

function Detail({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground" title={hint}>
        {label}
      </dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

function CourseRows({ row }: { row: StandingRow }) {
  const [open, setOpen] = useState(false);
  const detailId = `standing-${row.courseId}`;
  return (
    <Fragment>
      <TableRow className={cn(open && "border-b-0")}>
        <TableCell className="min-w-40 whitespace-normal">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={detailId}
              aria-label={`${open ? "Hide" : "Show"} more about ${row.name}`}
              className="-ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
            </button>
            <Link
              href={`/courses/${row.courseId}`}
              className="inline-flex min-w-0 items-center gap-2 font-bold hover:text-primary hover:underline"
            >
              <CourseDot color={row.color} />
              <span className="min-w-0 break-words">{row.name}</span>
            </Link>
          </div>
        </TableCell>
        <TableCell className="whitespace-normal">
          {row.percent === null ? (
            <StandingBadge standing={row.standing} />
          ) : (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
        <TableCell className="whitespace-normal">
          <PointsToNext row={row} />
        </TableCell>
        <TableCell>
          <MomentumBadge row={row} />
        </TableCell>
      </TableRow>
      {open && (
        <TableRow id={detailId} className="bg-muted/30 hover:bg-muted/30">
          <TableCell colSpan={5} className="whitespace-normal">
            <dl className="grid gap-x-6 gap-y-3 py-1 sm:grid-cols-2 lg:grid-cols-4">
              <Detail label="Not posted yet" hint="Parts of the grade that count but have no scores yet">
                {row.unposted.length === 0 ? (
                  DASH
                ) : (
                  <ul className="space-y-0.5">
                    {row.unposted.map((u) => (
                      <li key={u.name}>
                        {u.name} {pct(u.share)}
                      </li>
                    ))}
                  </ul>
                )}
              </Detail>
              <Detail label="Waiting to be graded" hint="Share of the final grade that is turned in but not graded yet">
                {row.pendingShare > 0 ? <span className="tabular-nums">{pct(row.pendingShare)}</span> : DASH}
              </Detail>
              <Detail label="Points before dropping a letter" hint="How far your grade could fall before it drops">
                <PointsBeforeDrop row={row} />
              </Detail>
              <Detail label="Score consistency" hint="How far apart your scores in this course are">
                <ConsistencyBadge row={row} />
              </Detail>
            </dl>
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}

/** One row per course: five columns that fit a phone, and a closed row of the rest under each course. */
export function StandingTable({
  rows,
  total,
}: {
  rows: StandingRow[];
  total: { gradedShare: number; pendingShare: number } | null;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Course</TableHead>
          <TableHead>Grade now</TableHead>
          <TableHead title="Share of the final grade that already has a grade">Graded so far</TableHead>
          <TableHead title="Points from your grade to the next letter's cutoff">Points to next letter</TableHead>
          <TableHead title="Your last 3 scores compared with your average across all your scores in that class">
            Recent direction
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <CourseRows key={row.courseId} row={row} />
        ))}
      </TableBody>
      {total && (
        <TableFooter>
          <TableRow>
            <TableCell className="font-bold">All courses</TableCell>
            <TableCell />
            <TableCell>
              <Bar graded={total.gradedShare} pending={total.pendingShare} />
            </TableCell>
            <TableCell colSpan={2} className="whitespace-normal text-xs text-muted-foreground">
              Each course counts the same, whatever its credits.
            </TableCell>
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}
