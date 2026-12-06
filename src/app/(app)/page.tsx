import type { Metadata } from "next";
import { Suspense } from "react";
import { NoCourses } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { SetupChecklist } from "@/features/home/components/setup-checklist";
import { getSetupChecklist } from "@/features/home/data/setup";
import { HeadlineSection, HeadlineSkeleton } from "@/features/home/components/headline-section";
import { CourseStanding, CourseStandingSkeleton } from "@/features/home/components/course-standing";

export const metadata: Metadata = { title: "Home" };

/**
 * Home: the semester at a glance. One row per course (Course standing) first, then the headline strip (Win, Heads up,
 * Do this, What's working). The semester comes from the shared choice in the top bar.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <PageHeader title="Home" />
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <CourseStandingSkeleton />
            <HeadlineSkeleton />
          </div>
        }
      >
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

  if (!anyCourses) {
    return (
      <>
        {setup && <SetupChecklist {...setup} />}
        <NoCourses />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {setup && <SetupChecklist {...setup} />}
      {ctx.courses.length === 0 ? (
        <EmptySemester name={ctx.selected?.name ?? null} />
      ) : (
        <>
          <Suspense fallback={<CourseStandingSkeleton />}>
            <CourseStanding semesterId={semesterId} />
          </Suspense>
          <Suspense fallback={<HeadlineSkeleton />}>
            <HeadlineSection semesterId={semesterId} />
          </Suspense>
        </>
      )}
    </div>
  );
}
