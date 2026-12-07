import type { Metadata } from "next";
import { Suspense } from "react";
import { NoCourses } from "@/shared/app-shell/no-data";
import { PageHeader } from "@/shared/app-shell/page-header";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { EmptySemester } from "@/shared/semester/empty-semester";
import { isDemoActive } from "@/shared/data/demo";
import { db } from "@/shared/db/client";
import { NameBanner } from "@/features/home/components/name-banner";
import { ProfileCard } from "@/features/home/components/profile-card";
import { profileCardOpen } from "@/features/home/lib/profile";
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
  // The optional "about you" card, for real accounts only (not the demo student).
  const demo = await isDemoActive();
  const needsName = !demo && !(student.firstName && student.lastName);
  const hello = student.firstName && !demo && (
    <p className="mb-3 text-sm text-muted-foreground">Welcome back, {student.firstName}.</p>
  );
  const nameBanner = needsName && <NameBanner />;
  const about = !demo && profileCardOpen(db, student.id) && <ProfileCard />;

  if (!anyCourses) {
    return (
      <>
        {hello}
        {nameBanner}
        {setup && <SetupChecklist {...setup} />}
        {about}
        <NoCourses />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {hello}
      {nameBanner}
      {setup && <SetupChecklist {...setup} />}
      {about}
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
