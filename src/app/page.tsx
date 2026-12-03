import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Loading, NoCourses, NoData } from "@/components/app-shell/no-data";
import { NeedsReviewPanel } from "@/components/canvas/needs-review";
import { AutoPlan } from "@/components/today/auto-plan";
import { PageHeader } from "@/components/app-shell/page-header";
import { ChangeStrip } from "@/components/today/change-strip";
import { FocusList } from "@/components/today/focus-list";
import { WeekStrip } from "@/components/today/week-strip";
import { getTodayView } from "@/lib/data/today";
import { formatMinutes } from "@/lib/format";

export default function TodayPage() {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Today" />
          <Loading label="your day" />
        </>
      }
    >
      <TodayContent />
    </Suspense>
  );
}

async function TodayContent() {
  const view = await getTodayView();
  if (!view) {
    return (
      <>
        <PageHeader title="Today" />
        <NoData />
      </>
    );
  }

  if (view.noCourses) {
    return (
      <>
        <PageHeader title="Today" description={view.todayLabel} />
        <NoCourses />
      </>
    );
  }

  const open = view.entries.filter((e) => !e.done).length;
  return (
    <>
      <PageHeader
        title="Today"
        description={`${view.todayLabel} · ${open} ${open === 1 ? "thing" : "things"} to focus on, most urgent first`}
        actions={<ChangeStrip changes={view.changes} />}
      />
      <NeedsReviewPanel items={view.reviews} />
      <section aria-labelledby="focus-heading" className="mb-3 flex min-h-0 flex-col">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="focus-heading" className="label-caps">
            Today&apos;s tasks and anything due in 48 hours
          </h2>
          <p
            className={
              view.plan.overCap
                ? "text-xs font-medium text-amber-700 dark:text-amber-400"
                : "text-xs text-muted-foreground"
            }
          >
            {formatMinutes(view.plan.todayMinutes)} planned of your {formatMinutes(view.plan.capMinutes)} daily cap
            {view.plan.overCap &&
              " · over cap: this work can't move later without missing a deadline, or one task is longer than the cap"}
          </p>
        </div>
        <FocusList entries={view.entries} />
      </section>
      <AutoPlan />
      <section aria-labelledby="week-heading" className="shrink-0">
        <div className="mb-2 flex items-baseline justify-between gap-4">
          <h2 id="week-heading" className="label-caps">
            This week
          </h2>
          <Link
            href="/timeline"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Full timeline
            <ArrowRight className="size-3" aria-hidden />
          </Link>
        </div>
        <WeekStrip days={view.week} />
      </section>
    </>
  );
}
