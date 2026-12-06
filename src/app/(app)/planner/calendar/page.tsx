import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoCourses, NoData } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { CalendarView, Legend, ListView, MonthNav } from "@/features/planner/components/calendar-views";
import { NeedsReviewPanel } from "@/features/data/canvas/components/needs-review";
import { SetupChecklist } from "@/features/home/components/setup-checklist";
import { getCurrentStudent } from "@/shared/data/courses";
import { getSetupChecklist } from "@/features/home/data/setup";
import { getTimelineView } from "@/features/planner/data/timeline";
import { getOpenReviews } from "@/features/data/data/canvas";
import { isValidMonth, monthOf } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/planner/calendar">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Calendar" />
          <Loading label="your calendar" />
        </>
      }
    >
      <CalendarContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CalendarContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [timeline, student] = await Promise.all([getTimelineView(), getCurrentStudent()]);
  const setup = getSetupChecklist(student);
  if (!timeline || !student) {
    return (
      <>
        <PageHeader title="Calendar" />
        <NoData />
      </>
    );
  }
  if (timeline.courses.length === 0) {
    return (
      <>
        <PageHeader title="Calendar" />
        {setup && <SetupChecklist {...setup} />}
        <NoCourses />
      </>
    );
  }

  const mode = sp.view === "list" ? "list" : "calendar";
  const monthParam = typeof sp.month === "string" ? sp.month : undefined;
  const month = isValidMonth(monthParam) ? monthParam : monthOf(timeline.today);

  const reviews = await getOpenReviews(student.id);

  return (
    <>
      <PageHeader title="Calendar" />
      {setup && <SetupChecklist {...setup} />}
      <NeedsReviewPanel items={reviews} />
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
          <nav className="inline-flex rounded-lg border p-0.5 text-sm" aria-label="View">
            {(["calendar", "list"] as const).map((v) => (
              <Link
                key={v}
                href={v === "list" ? "/planner/calendar?view=list" : `/planner/calendar?month=${month}`}
                aria-current={mode === v ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground capitalize hover:text-foreground",
                  mode === v && "bg-muted text-foreground",
                )}
              >
                {v === "calendar" ? "Month" : "List"}
              </Link>
            ))}
          </nav>
          {mode === "calendar" && <MonthNav month={month} today={timeline.today} />}
          <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1">
            <Legend view={timeline} />
          </div>
        </div>

        {mode === "calendar" ? (
          <CalendarView view={timeline} month={month} />
        ) : (
          <ListView view={timeline} showPast={sp.past === "1"} />
        )}
      </div>
    </>
  );
}
