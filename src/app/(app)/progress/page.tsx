import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getStatisticsContext } from "@/shared/data/statistics";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { cn } from "@/shared/lib/utils";
import { GoalsTab } from "@/features/progress/components/goals-tab";
import { GpaTab } from "@/features/progress/components/gpa-tab";
import { HabitsTab } from "@/features/progress/components/habits-tab";
import { PROGRESS_TABS, progressTabOf } from "@/features/progress/routes";

export const metadata: Metadata = { title: "Progress" };

/** Progress: are you on the way to your goals, where is your GPA heading, and which habits go with your best scores. */
export default function ProgressPage({ searchParams }: PageProps<"/progress">) {
  return (
    <>
      <PageHeader title="Progress" />
      <Suspense fallback={<Loading label="your progress" />}>
        <ProgressBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ProgressBody({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = progressTabOf(sp.tab);
  const semesterId = singleSemesterId(await getSemesterChoice(sp));
  const ctx = await getStatisticsContext(semesterId);

  return (
    <div className="space-y-4">
      <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label="Progress views">
        {PROGRESS_TABS.map((t) => (
          <Link
            key={t.id}
            href={`/progress?tab=${t.id}`}
            title={t.blurb}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "rounded-md px-4 py-1.5 text-muted-foreground hover:text-foreground",
              tab === t.id && "bg-muted font-medium text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-muted-foreground">{PROGRESS_TABS.find((t) => t.id === tab)?.blurb}</p>

      {tab === "gpa" ? (
        <GpaTab ctx={ctx} />
      ) : ctx.courses.length === 0 ? (
        <EmptySemester name={ctx.selected?.name ?? null} />
      ) : tab === "habits" ? (
        <HabitsTab ctx={ctx} />
      ) : (
        <GoalsTab ctx={ctx} />
      )}

      <p className="text-sm">
        <Link href="/planner/insights" className="font-medium text-primary hover:underline">
          All findings →
        </Link>
        <span className="ml-2 text-muted-foreground">The full ranked list, with the chart behind each one.</span>
      </p>
    </div>
  );
}
