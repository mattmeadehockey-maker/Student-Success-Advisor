import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { NeedsReviewPanel } from "@/components/canvas/needs-review";
import { AutoPlan } from "@/components/today/auto-plan";
import { PageHeader } from "@/components/app-shell/page-header";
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

  const open = view.entries.filter((e) => !e.done).length;
  return (
    <>
      <PageHeader
        title="Today"
        description={`${view.todayLabel} · ${open} ${open === 1 ? "thing" : "things"} to focus on, ranked by urgency, grade weight, and how far each class is from your target.`}
      />
      <NeedsReviewPanel items={view.reviews} />
      <section aria-labelledby="focus-heading" className="mb-10">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="focus-heading" className="text-sm font-semibold">
            Today&apos;s tasks and anything due in 48 hours
          </h2>
          <p className={view.plan.overCap ? "text-xs font-medium text-amber-700 dark:text-amber-400" : "text-xs text-muted-foreground"}>
            {formatMinutes(view.plan.todayMinutes)} planned of your {formatMinutes(view.plan.capMinutes)} daily cap
            {view.plan.overCap && " · over cap: this work can't move later without missing a deadline, or one task is longer than the cap"}
          </p>
        </div>
        <FocusList entries={view.entries} />
      </section>
      <AutoPlan />
      <section aria-labelledby="week-heading">
        <h2 id="week-heading" className="mb-3 text-sm font-semibold">
          This week
        </h2>
        <WeekStrip days={view.week} />
      </section>
    </>
  );
}
