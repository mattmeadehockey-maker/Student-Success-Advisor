import { FileText, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseDot } from "@/components/course-chip";
import { GradeChart } from "@/components/courses/grade-chart";
import { StandingBadge } from "@/components/grades/standing-badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCourseCards } from "@/lib/data/courses";
import { getPendingSyllabi } from "@/lib/data/syllabus";
import { dueLabel } from "@/lib/dates";
import { formatPercent } from "@/lib/format";

export const metadata: Metadata = { title: "Courses" };

export default function CoursesPage() {
  return (
    <>
      <PageHeader
        title="Courses"
        description="Where each grade stands against your target."
        actions={
          <Link href="/syllabus/new" className={buttonVariants({ variant: "outline" })}>
            <Upload aria-hidden /> Upload syllabus
          </Link>
        }
      />
      <Suspense fallback={<Loading label="courses" />}>
        <PendingSyllabi />
        <CourseGrid />
      </Suspense>
    </>
  );
}

const PENDING_LABEL = { ready: "Ready to review", failed: "Couldn't be read", extracting: "Being read", confirmed: "Imported" } as const;

async function PendingSyllabi() {
  const pending = await getPendingSyllabi();
  if (pending.length === 0) return null;
  return (
    <section aria-label="Syllabi waiting for review" className="mb-4 rounded-xl border border-dashed p-3">
      <ul className="space-y-1">
        {pending.map((p) => (
          <li key={p.id}>
            <Link href={`/syllabus/${p.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate font-medium">{p.originalName}</span>
              <span className="shrink-0 text-muted-foreground">
                {p.courseCode ?? "New course"} · {PENDING_LABEL[p.status]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function CourseGrid() {
  const { student, cards } = await getCourseCards();
  if (!student) return <NoData />;
  const now = new Date();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {cards.map((c) => (
        <Link key={c.id} href={`/courses/${c.id}`} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
          <Card className="h-full transition-colors group-hover:bg-muted/30">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <CardTitle className="flex items-center gap-2">
                    <CourseDot color={c.color} className="size-2.5" />
                    {c.code}
                  </CardTitle>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.name}</p>
                </div>
                <StandingBadge standing={c.standing} />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="text-3xl font-semibold tabular-nums">
                    {formatPercent(c.current.percent)}
                    <span className="ml-2 text-lg font-medium text-muted-foreground">{c.current.letter ?? ""}</span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Target {c.targetGrade} ({c.targetPercent}%) ·{" "}
                    {c.required.status === "locked"
                      ? "locked in"
                      : c.required.status === "impossible"
                        ? "out of reach"
                        : `need ${formatPercent(c.required.requiredPercent)} on the rest`}
                  </div>
                </div>
                {c.unmodeledRuleCount > 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">
                    {c.unmodeledRuleCount} rule{c.unmodeledRuleCount > 1 ? "s" : ""} not modeled
                  </span>
                )}
              </div>
              <GradeChart points={c.history} color={c.color} targetPercent={c.targetPercent} timeZone={student.timezone} />
              <div className="border-t pt-3 text-sm">
                <span className="text-muted-foreground">Next: </span>
                {c.nextDeadline ? (
                  <>
                    <span className="font-medium">{c.nextDeadline.title}</span>
                    <span className="text-muted-foreground"> · {dueLabel(c.nextDeadline.dueAt, now, student.timezone)}</span>
                  </>
                ) : (
                  <span className="text-muted-foreground">nothing scheduled</span>
                )}
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
