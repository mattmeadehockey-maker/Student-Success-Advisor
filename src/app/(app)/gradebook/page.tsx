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
import { CoursesTab } from "@/features/courses/components/courses-tab";
import { GpaTab } from "@/features/progress/components/gpa-tab";
import { HabitsTab } from "@/features/progress/components/habits-tab";
import { GRADEBOOK_TABS, gradebookTabOf, type GradebookTabId } from "@/features/gradebook/routes";

export const metadata: Metadata = { title: "Gradebook" };

/** Gradebook: your courses, your GPA and the habits that go with your best scores, as tabs on one page. */
export default function GradebookPage({ searchParams }: PageProps<"/gradebook">) {
  return (
    <>
      <PageHeader title="Gradebook" />
      <Suspense fallback={<Loading label="your gradebook" />}>
        <GradebookBody searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function GradebookBody({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = gradebookTabOf(sp.tab);

  return (
    <div className="space-y-4">
      <TabBar tab={tab} />
      {tab === "courses" ? (
        <Suspense fallback={<Loading label="your courses" />}>
          <CoursesTab />
        </Suspense>
      ) : (
        <Suspense fallback={<Loading label={tab === "gpa" ? "your GPA" : "your habits"} />}>
          <ProgressTab tab={tab} sp={sp} />
        </Suspense>
      )}
    </div>
  );
}

function TabBar({ tab }: { tab: GradebookTabId }) {
  return (
    <nav className="inline-flex rounded-lg border bg-card p-0.5 text-sm" aria-label="Gradebook views">
      {GRADEBOOK_TABS.map((t) => (
        <Link
          key={t.id}
          href={`/gradebook?tab=${t.id}`}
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
  );
}

async function ProgressTab({
  tab,
  sp,
}: {
  tab: Exclude<GradebookTabId, "courses">;
  sp: Record<string, string | string[] | undefined>;
}) {
  const semesterId = singleSemesterId(await getSemesterChoice(sp));
  const ctx = await getStatisticsContext(semesterId);
  if (tab === "gpa") return <GpaTab ctx={ctx} />;
  if (ctx.courses.length === 0) return <EmptySemester name={ctx.selected?.name ?? null} />;
  return <HabitsTab ctx={ctx} />;
}
