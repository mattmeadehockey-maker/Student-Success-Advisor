import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { CourseSettingsForm, DisplayNameForm } from "@/components/settings/forms";
import { SettingsScreen } from "@/components/settings/parts";
import { Card, CardContent } from "@/components/ui/card";
import { cleanDisplayName } from "@/lib/course-name";
import { getCourseBundles, getCurrentStudent } from "@/lib/data/courses";
import { scaleFor } from "@/lib/db/mappers";

export const metadata: Metadata = { title: "Course settings" };

export default function CourseSettingsPage({ params }: PageProps<"/settings/courses/[id]">) {
  return (
    <SettingsScreen
      title="Course settings"
      description="A letter target, or Pass / Fail and the lowest percent that passes. Open Grade scale to enter the cutoffs your syllabus uses. The term start turns dates like “Week 7” into real dates."
    >
      <Suspense fallback={<Loading label="the course" />}>
        <CourseSettings params={params} />
      </Suspense>
    </SettingsScreen>
  );
}

async function CourseSettings({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const student = await getCurrentStudent();
  const b = (await getCourseBundles(student.id)).find((c) => c.id === id);
  if (!b) notFound();

  return (
    <Card size="sm">
      <CardContent>
        <DisplayNameForm
          course={{ id: b.id, officialCode: b.officialCode ?? b.code, displayName: cleanDisplayName(b.displayName) }}
        />
        <CourseSettingsForm
          course={{
            id: b.id,
            code: b.code,
            name: b.name,
            color: b.color,
            targetGrade: b.targetGrade,
            passingPercent: b.passingPercent,
            termStartDate: b.termStartDate,
            letters: scaleFor(b.scale, b.defaultScale),
            gradedCredits: b.gradedCredits,
            gradingMode: b.gradingMode,
            categories: [...b.categories]
              .sort((x, y) => x.position - y.position)
              .map((c) => ({
                id: c.id,
                name: c.name,
                weight: c.weight,
                dropLowest: c.dropLowest,
              })),
          }}
        />
      </CardContent>
    </Card>
  );
}
