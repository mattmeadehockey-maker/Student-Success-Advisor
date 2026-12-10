import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { Loading, NoCourses, NoData } from "@/shared/app-shell/no-data";
import { AddEventButton } from "@/features/planner/components/add-event";
import { CalendarBoard } from "@/features/planner/components/calendar-board";
import { Legend, ListView, MonthNav } from "@/features/planner/components/calendar-views";
import { NeedsReviewPanel } from "@/features/data/canvas/components/needs-review";
import { getCurrentStudent } from "@/shared/data/courses";
import { getSetupSteps } from "@/features/home/data/setup";
import { courseStep } from "@/features/home/lib/setup";
import { getTimelineView } from "@/features/planner/data/timeline";
import { getOpenReviews } from "@/features/data/data/canvas";
import { isValidMonth, monthOf } from "@/shared/lib/dates";
import { cn } from "@/shared/lib/utils";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  return (
    <>
      <PageHeader title="Calendar" />
      <Suspense
        fallback={
          <>
            <Loading label="your calendar" />
          </>
        }
      >
        <CalendarContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CalendarContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const [timeline, student] = await Promise.all([getTimelineView(), getCurrentStudent()]);
  if (!timeline || !student) {
    return (
      <>
        <NoData />
      </>
    );
  }
  if (timeline.courses.length === 0) {
    return (
      <>
        <NoCourses step={courseStep(getSetupSteps(student))} />
      </>
    );
  }

  const mode = sp.view === "month" ? "calendar" : "list";
  const monthParam = typeof sp.month === "string" ? sp.month : undefined;
  const month = isValidMonth(monthParam) ? monthParam : monthOf(timeline.today);

  const reviews = await getOpenReviews(student.id);

  return (
    <>
      <NeedsReviewPanel items={reviews} />
      <div className="flex flex-1 flex-col gap-3">
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
          <nav className="inline-flex rounded-lg border p-0.5 text-sm" aria-label="View">
            {(["list", "calendar"] as const).map((v) => (
              <Link
                key={v}
                href={v === "list" ? "/calendar" : `/calendar?view=month&month=${month}`}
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
            {mode === "list" && (
              <AddEventButton
                courses={timeline.courses.map((c) => ({ id: c.id, code: c.code }))}
                today={timeline.today}
              />
            )}
          </div>
        </div>

        {mode === "calendar" ? (
          <CalendarBoard
            view={timeline}
            month={month}
            courses={timeline.courses.map((c) => ({ id: c.id, code: c.code }))}
          />
        ) : (
          <ListView view={timeline} showPast={sp.past === "1"} showEarlierDays={sp.earlier === "1"} />
        )}
      </div>
    </>
  );
}
