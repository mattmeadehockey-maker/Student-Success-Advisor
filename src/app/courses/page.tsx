import { FileText, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoCourses, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseDot } from "@/components/course-chip";
import { GapBar } from "@/components/courses/gap-bar";
import { GradeChart } from "@/components/courses/grade-chart";
import { StandingBadge } from "@/components/grades/standing-badge";
import { buttonVariants } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCourseCards } from "@/lib/data/courses";
import { getSyllabusList } from "@/lib/data/syllabus";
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
        <Syllabi />
        <CourseGrid />
      </Suspense>
    </>
  );
}

const STATUS_LABEL = {
  ready: "Ready to review",
  failed: "Couldn't be read",
  extracting: "Being read",
  confirmed: "Imported",
} as const;

/** Every syllabus uploaded: one line when closed; open by default when one needs attention. */
async function Syllabi() {
  const docs = await getSyllabusList();
  if (docs.length === 0) return null;
  const imported = docs.filter((d) => d.status === "confirmed").length;
  const waiting = docs.length - imported;
  return (
    <details
      className="group mb-3 shrink-0 rounded-sm border border-rule-strong px-3 py-1.5 text-sm"
      open={waiting > 0}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2">
        <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="label-caps">Syllabi</span>
        <span className="text-muted-foreground">
          {docs.length} uploaded · {imported} imported
          {waiting > 0 && <span className="text-amber-700 dark:text-amber-400"> · {waiting} need attention</span>}
        </span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          <span className="group-open:hidden">Show</span>
          <span className="hidden group-open:inline">Hide</span>
        </span>
      </summary>
      <ScrollArea label="Uploaded syllabi" rows="li" className="mt-1.5 max-h-28 min-h-0 flex-none">
        <ul className="divide-y">
          {docs.map((d) => (
            <li key={d.id}>
              <Link
                href={`/syllabus/${d.id}`}
                className="flex items-center gap-2 rounded-sm px-1 py-1.5 hover:bg-muted"
              >
                {d.courseColor && <CourseDot color={d.courseColor} />}
                <span className="w-20 shrink-0 font-medium">{d.courseCode ?? "New course"}</span>
                <span className="truncate">{d.originalName}</span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {d.status === "confirmed" ? d.when : `${STATUS_LABEL[d.status]} · ${d.when}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </details>
  );
}

async function CourseGrid() {
  const { student, cards } = await getCourseCards();
  if (!student) return <NoData />;
  if (cards.length === 0) return <NoCourses />;
  const now = new Date();
  // Cards share the screen: 2 across up to 4 courses, then 3, then 4. Rows split the height.
  const cols = cards.length <= 4 ? "grid-cols-2" : cards.length <= 6 ? "grid-cols-3" : "grid-cols-4";

  return (
    <ScrollArea label="Courses" rows="a" innerClassName={`grid h-full auto-rows-fr gap-3 ${cols}`}>
      {cards.map((c) => (
        <Link
          key={c.id}
          href={`/courses/${c.id}`}
          className="group min-h-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Card size="sm" className="h-full transition-colors group-hover:border-rule-strong group-hover:bg-muted/30">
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
            <CardContent className="flex min-h-0 flex-1 flex-col gap-2">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="figure text-[28px] leading-8">
                    {formatPercent(c.current.percent)}
                    <span className="ml-2 text-xl font-medium text-muted-foreground [font-variant-caps:all-small-caps]">
                      {c.current.letter ?? ""}
                    </span>
                  </div>
                  <p className="text-sm">{c.path.short}</p>
                </div>
                {c.unmodeledRuleCount > 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">
                    {c.unmodeledRuleCount} rule{c.unmodeledRuleCount > 1 ? "s" : ""} not modeled
                  </span>
                )}
              </div>
              <GapBar
                current={c.current.percent}
                needed={c.required.status === "achievable" ? c.required.requiredPercent : null}
                target={c.targetPercent}
                targetLabel={c.targetGrade}
              />
              <div className="min-h-8 flex-1">
                <GradeChart
                  points={c.history}
                  color={c.color}
                  targetPercent={c.targetPercent}
                  targetLabel={c.targetGrade}
                  timeZone={student.timezone}
                  height="100%"
                />
              </div>
              <div className="truncate border-t border-dotted border-rule-strong pt-2 text-sm">
                <span className="text-muted-foreground">Next: </span>
                {c.nextDeadline ? (
                  <>
                    <span className="font-medium">{c.nextDeadline.title}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {dueLabel(c.nextDeadline.dueAt, now, student.timezone)}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">nothing scheduled</span>
                )}
              </div>
            </CardContent>
          </Card>
        </Link>
      ))}
    </ScrollArea>
  );
}
