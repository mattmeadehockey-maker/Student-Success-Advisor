import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoCourses } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { isDemoActive } from "@/shared/data/demo";
import { SetupChecklist } from "@/features/home/components/setup-checklist";
import { getSetupChecklist } from "@/features/home/data/setup";
import { TodayOverview, TodayOverviewSkeleton } from "@/features/home/components/today-overview";

export const metadata: Metadata = { title: "Today" };

/**
 * Home: the semester at a glance on one screen: four numbers, the courses, what is coming up, and the findings. The semester comes from the shared choice in the top bar.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <PageHeader title="Today" />
      <Suspense fallback={<TodayOverviewSkeleton />}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HomeContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const semesterId = singleSemesterId(await getSemesterChoice(await searchParams));
  const [student, ctx] = await Promise.all([getCurrentStudent(), getStatisticsContext(semesterId)]);
  const setup = getSetupChecklist(student);
  const anyCourses = ctx.semesters.some((s) => s.courseCount > 0);
  const demo = await isDemoActive();
  const needsName = !demo && !(student.firstName && student.lastName);
  const hello = student.firstName && !demo && (
    <p className="text-sm text-muted-foreground">Welcome back, {student.firstName}.</p>
  );
  const nameNote = needsName && (
    <p className="text-sm text-muted-foreground">
      Add your name and a few optional details in{" "}
      <Link href="/settings/account" className="text-primary underline">
        Settings → Account
      </Link>
      .
    </p>
  );

  if (!anyCourses) {
    return (
      <>
        {hello}
        {nameNote}
        {setup && <SetupChecklist {...setup} />}
        <NoCourses />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {hello}
      {setup && <SetupChecklist {...setup} />}
      {ctx.courses.length === 0 ? (
        <EmptySemester name={ctx.selected?.name ?? null} />
      ) : (
        <>
          <Suspense fallback={<TodayOverviewSkeleton />}>
            <TodayOverview semesterId={semesterId} />
          </Suspense>
        </>
      )}
      {nameNote}
    </div>
  );
}
