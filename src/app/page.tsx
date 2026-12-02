import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { FocusList } from "@/components/today/focus-list";
import { WeekStrip } from "@/components/today/week-strip";
import { getTodayView } from "@/lib/data/today";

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
      <section aria-labelledby="focus-heading" className="mb-10">
        <h2 id="focus-heading" className="mb-3 text-sm font-semibold">
          Today&apos;s tasks and anything due in 48 hours
        </h2>
        <FocusList entries={view.entries} />
      </section>
      <section aria-labelledby="week-heading">
        <h2 id="week-heading" className="mb-3 text-sm font-semibold">
          This week
        </h2>
        <WeekStrip days={view.week} />
      </section>
    </>
  );
}
