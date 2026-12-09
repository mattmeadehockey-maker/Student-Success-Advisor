import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { CourseSettingsForm, DisplayNameForm } from "@/shared/settings/forms";
import { SettingsScreen } from "@/shared/settings/parts";
import { Card, CardContent } from "@/shared/ui/card";
import { cleanDisplayName } from "@/shared/lib/course-name";
import { getCourseBundles, getCurrentStudent } from "@/shared/data/courses";
import { scaleFor } from "@/shared/db/mappers";

export const metadata: Metadata = { title: "Course settings" };

export default function CourseSettingsPage({ params }: PageProps<"/settings/courses/[id]">) {
  return (
    <SettingsScreen
      title="Course settings"
      description="Pick the letter you are aiming for (your goal), or Pass / Fail and the lowest percent that passes. Your syllabus decides the cutoffs; set the rest in Grades & GPA. The semester start turns dates like “Week 7” into real dates."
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
