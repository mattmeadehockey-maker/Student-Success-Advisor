import { officialLine } from "@/shared/lib/course-name";
import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { CourseDot } from "@/shared/components/course-chip";
import { StandingBadge } from "@/shared/components/standing-badge";
import { DashboardTabBar } from "@/features/courses/components/dashboard-tab-bar";
import { dashboardTabFromParam, isPlanTab } from "@/features/courses/components/dashboard-tabs";
import { GpaCards } from "@/features/courses/components/gpa-cards";
import { FocusOfWeek } from "@/features/planner/components/focus-of-week";
import { MonthTab } from "@/features/planner/components/month-tab";
import { PlanStatusBar } from "@/features/planner/components/plan-status-bar";
import { SemesterTab } from "@/features/planner/components/semester-tab";
import { WeekTab } from "@/features/planner/components/week-tab";
import { StatBoxSkeleton } from "@/shared/components/stat-box";
import { SemesterList, type SemesterItem } from "@/features/courses/components/semester-list";
import { EarlierSemesters } from "@/features/data/transcript/components/earlier-semesters";
import { UploadForm } from "@/features/courses/syllabus/components/upload-form";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { getSemesterGroups, type CourseCard } from "@/shared/data/courses";
import { getSyllabusList } from "@/features/courses/data/syllabus";
import { dueLabel } from "@/shared/lib/dates";
import { formatPercent } from "@/shared/lib/format";
import { anthropicConfigured } from "@/features/courses/syllabus/service";

export const metadata: Metadata = { title: "Dashboard" };

const DESCRIPTION =
  "Your GPA and your classes by semester, and what to do next this week, this month and this semester.";

export default function CoursesPage({ searchParams }: PageProps<"/courses">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Dashboard" description={DESCRIPTION} />
          <Loading label="your dashboard" />
        </>
      }
    >
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = dashboardTabFromParam(sp.tab);
  return (
    <>
      <PageHeader title="Dashboard" description={DESCRIPTION} />
      <DashboardTabBar active={tab.id} />
      <div
        id="dashboard-tab-panel"
        role="tabpanel"
        aria-labelledby={`dashboard-tab-${tab.id}`}
        tabIndex={-1}
        className="outline-none"
      >
        {isPlanTab(tab) ? (
          <>
            <Suspense fallback={<div className="mb-3 h-6" />}>
              <PlanStatusBar />
            </Suspense>
            <Suspense
              fallback={
                <div className="mb-4 h-20 animate-pulse rounded-md bg-muted" role="status" aria-label="Loading" />
              }
            >
              <FocusOfWeek />
            </Suspense>
            <p className="mb-3 text-sm text-muted-foreground">{tab.blurb}</p>
            <Suspense fallback={<StatBoxSkeleton wide />}>
              {tab.id === "month" ? <MonthTab /> : tab.id === "semester" ? <SemesterTab /> : <WeekTab />}
            </Suspense>
          </>
        ) : (
          <Suspense fallback={<Loading label="your classes" />}>
            <Semesters />
          </Suspense>
        )}
      </div>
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
      <ScrollArea label="Uploaded syllabi" className="mt-1.5">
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

/** A course's preview card: where it stands, its target, and what's next. */
function CourseCardLink({ c, now, timezone }: { c: CourseCard; now: Date; timezone: string }) {
  return (
    <Link
      href={`/courses/${c.id}`}
      className="group flex flex-col overflow-hidden rounded-md border bg-card transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
    >
      {/* The banner is the course's color, the same one used for it on the calendar. */}
      <div className="h-20 shrink-0" style={{ backgroundColor: c.color }} aria-hidden />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-primary group-hover:underline">{c.code}</h3>
            <p className="truncate text-sm text-muted-foreground">{officialLine(c)}</p>
          </div>
          <StandingBadge standing={c.standing} className="shrink-0" />
        </div>
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="label-caps">Current</div>
            <div className="figure text-2xl leading-8">
              {formatPercent(c.current.percent)}
              <span className="ml-2 text-lg font-medium text-muted-foreground">{c.current.letter ?? ""}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="label-caps">Target</div>
            <div className="figure text-2xl leading-8">{c.targetGrade}</div>
          </div>
        </div>
        <div className="mt-auto truncate border-t pt-2 text-sm">
          <span className="text-muted-foreground">Next: </span>
          {c.nextDeadline ? (
            <>
              <span className="font-bold">{c.nextDeadline.title}</span>
              <span className="text-muted-foreground"> · {dueLabel(c.nextDeadline.dueAt, now, timezone)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">nothing scheduled</span>
          )}
        </div>
      </div>
    </Link>
  );
}

async function Semesters() {
  const { student, groups, unsorted, gpa } = await getSemesterGroups();
  const now = new Date();
  const configured = anthropicConfigured(student.id);

  const gridFor = (cards: CourseCard[]) => (
    <ScrollArea label="Courses" innerClassName="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-4">
      {cards.map((c) => (
        <CourseCardLink key={c.id} c={c} now={now} timezone={student.timezone} />
      ))}
    </ScrollArea>
  );

  const items: SemesterItem[] = groups.map(({ semester, cards }) => ({
    id: semester.id,
    name: semester.name,
    courseCount: cards.length,
    content:
      cards.length > 0 ? (
        gridFor(cards)
      ) : (
        <p className="text-sm text-muted-foreground">No courses in this semester yet. Upload a syllabus below.</p>
      ),
    upload: (
      <div className="rounded-md border border-dashed p-3">
        <h3 className="label-caps mb-2">Upload a syllabus to {semester.name}</h3>
        <UploadForm
          courses={cards.map((c) => ({ id: c.id, code: c.code, name: c.name }))}
          defaultCourseId=""
          semesterId={semester.id}
          disabled={!configured}
        />
        {!configured && (
          <p className="mt-2 text-xs text-muted-foreground">
            Add your Claude API key in{" "}
            <Link href="/settings/syllabi" className="underline underline-offset-4">
              Settings → Syllabi
            </Link>{" "}
            to read syllabi.
          </p>
        )}
      </div>
    ),
  }));

  return (
    <>
      <GpaCards latest={gpa.latest} cumulative={gpa.cumulative} creditsEarned={gpa.creditsEarned} />
      <Syllabi />
      <SemesterList items={items} />
      <Suspense fallback={null}>
        <EarlierSemesters />
      </Suspense>
      {unsorted.length > 0 && (
        <section className="mt-4">
          <h2 className="label-caps mb-2">Not in a semester</h2>
          {gridFor(unsorted)}
        </section>
      )}
    </>
  );
}
