import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, NoCourses } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { SetupChecklist } from "@/features/home/components/setup-checklist";
import { getSetupChecklist } from "@/features/home/data/setup";
import { HeadlineSection, HeadlineSkeleton } from "@/features/home/components/headline-section";
import { CourseStanding, CourseStandingSkeleton } from "@/features/home/components/course-standing";

export const metadata: Metadata = { title: "Home" };

/**
 * Home: the semester at a glance. The headline strip (Win, Heads up, Do this, What's working) and one row per course
 * (Course standing). The semester comes from the shared choice in the top bar.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <PageHeader title="Home" />
      <Suspense fallback={<Loading label="your semester" />}>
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
        <p className="rounded-lg border p-6 text-sm">
          {ctx.selected ? `${ctx.selected.name} has no courses yet.` : "This semester has no courses yet."} Pick another
          semester at the top, or add courses to this one on the Courses page.
        </p>
      ) : (
        <>
          <Suspense fallback={<HeadlineSkeleton />}>
            <HeadlineSection semesterId={semesterId} />
          </Suspense>
          <Suspense fallback={<CourseStandingSkeleton />}>
            <CourseStanding semesterId={semesterId} />
          </Suspense>
        </>
      )}
    </div>
  );
}
