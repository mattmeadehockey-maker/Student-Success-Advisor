import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { GradeScaleForm } from "@/shared/settings/grade-scale-form";
import { DegreeGoalsForm } from "@/shared/settings/degree-goals-form";
import { PriorGpaForm } from "@/shared/settings/prior-gpa-form";
import { SettingsScreen } from "@/shared/settings/parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";
import { loadHistory } from "@/features/data/transcript/history";

export const metadata: Metadata = { title: "Grade scale & GPA" };

export default function GradingSettingsPage() {
  return (
    <SettingsScreen
      title="Grade scale & GPA"
      description="The letter cutoffs and GPA points the app uses. The starting values are a common US scale; change any of them to match your school."
    >
      <Suspense fallback={<Loading label="your grade scale" />}>
        <GradingDetails />
      </Suspense>
    </SettingsScreen>
  );
}

async function GradingDetails() {
  const student = await getCurrentStudent();
  const rows = studentScale(db, student.id);
  const isDefault = JSON.stringify(rows) === JSON.stringify(DEFAULT_SCALE_ROWS);
  const hasTranscript = loadHistory(db, student.id, rows) !== null;

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Letters</CardTitle>
          <CardDescription className="text-xs">
            Each letter has the lowest percent that earns it and the GPA points it is worth. A course whose syllabus
            gave its own cutoffs keeps them; this scale covers every other course, and its points turn any letter into
            GPA. Set each course&apos;s graded credits in its own row under{" "}
            <Link href="/settings" className="underline underline-offset-4">
              Settings
            </Link>
            ; pass/fail courses don&apos;t count.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GradeScaleForm rows={rows} defaults={DEFAULT_SCALE_ROWS} isDefault={isDefault} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Earlier grades</CardTitle>
          <CardDescription className="text-xs">
            Your cumulative GPA from before the courses in this app, and the graded credits it is based on. It is
            blended into your cumulative GPA, weighted by those credits. Only count credits that are not already in a
            course here, and leave both empty if you have none.
          </CardDescription>
          {hasTranscript && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              You imported a transcript, so it replaces these numbers in your cumulative GPA (they are kept here but not
              counted, so nothing is counted twice).
            </p>
          )}
        </CardHeader>
        <CardContent>
          <PriorGpaForm gpa={student.priorGpa} credits={student.priorCredits} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Honors and degree</CardTitle>
          <CardDescription className="text-xs">
            The GPA each honors level needs at your school, and how many credits you need to graduate. They drive the
            honors lines and the GPA you still need on Progress → GPA. Leave the cutoffs empty to use the suggested ones
            shown in the boxes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DegreeGoalsForm honors={student.honorsCutoffs} creditsRequired={student.creditsRequired} />
        </CardContent>
      </Card>
    </>
  );
}
