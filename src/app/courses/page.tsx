import type { Metadata } from "next";
import { Suspense } from "react";
import { ComingSoon, PageHeader } from "@/components/app-shell/page-header";
import { StandingBadge } from "@/components/grades/standing-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCourseSummaries } from "@/lib/data/courses";
import { formatDue, formatPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Courses" };

export default function CoursesPage() {
  return (
    <>
      <PageHeader title="Courses" description="Where each grade stands against your target." />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading courses…</p>}>
        <CourseTable />
      </Suspense>
      <div className="mt-8">
        <ComingSoon section="section 3">
          Course cards with a grade-over-time chart, and a detail page with category breakdown, editable scores,
          target calculator and what-if sliders. The table above is a seed-data check.
        </ComingSoon>
      </div>
    </>
  );
}

async function CourseTable() {
  const { student, summaries } = await getCourseSummaries();

  if (!student) {
    return (
      <div className="rounded-lg border p-6 text-sm">
        No data yet. Run <code className="rounded bg-muted px-1.5 py-0.5">npm run db:seed</code> to load the demo
        student, then reload.
      </div>
    );
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Course</TableHead>
            <TableHead>Mode</TableHead>
            <TableHead className="text-right">Current</TableHead>
            <TableHead className="text-right">Projected final</TableHead>
            <TableHead className="text-right">Target</TableHead>
            <TableHead className="text-right">Needed on rest</TableHead>
            <TableHead>Standing</TableHead>
            <TableHead>Next deadline</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {summaries.map((s) => (
            <TableRow key={s.id}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} aria-hidden />
                  <div>
                    <div className="font-medium">{s.code}</div>
                    <div className="text-xs text-muted-foreground">{s.name}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell className="capitalize text-muted-foreground">{s.gradingMode}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatPercent(s.current.percent)} <span className="text-muted-foreground">{s.current.letter}</span>
              </TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                {formatPercent(s.projected.percent)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {s.targetGrade} <span className="text-muted-foreground">({s.targetPercent}%)</span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {s.required.status === "locked" ? "Locked in" : formatPercent(s.required.requiredPercent)}
              </TableCell>
              <TableCell>
                <StandingBadge standing={s.standing} />
              </TableCell>
              <TableCell className="text-sm">
                {s.nextDeadline ? (
                  <>
                    <div>{s.nextDeadline.title}</div>
                    <div className="text-xs text-muted-foreground">{formatDue(s.nextDeadline.dueAt, student.timezone)}</div>
                  </>
                ) : (
                  "—"
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
