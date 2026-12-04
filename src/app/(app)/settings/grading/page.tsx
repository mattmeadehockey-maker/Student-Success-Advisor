import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/components/app-shell/no-data";
import { GradeScaleForm } from "@/components/settings/grade-scale-form";
import { PriorGpaForm } from "@/components/settings/prior-gpa-form";
import { SettingsScreen } from "@/components/settings/parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentStudent } from "@/lib/data/courses";
import { db } from "@/lib/db/client";
import { DEFAULT_SCALE_ROWS } from "@/lib/gpa";
import { studentScale } from "@/lib/gpa-store";
import { loadHistory } from "@/lib/transcript/history";

export const metadata: Metadata = { title: "Grade scale & GPA" };

export default function GradingSettingsPage() {
  return (
    <SettingsScreen
      title="Grade scale & GPA"
      description="The letter cutoffs and GPA points your dashboard uses. The starting values are Babson College's."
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
          <CardTitle>Letter grades</CardTitle>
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
            Your cumulative GPA from before the courses on your Dashboard, and the graded credits it is based on. It is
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
    </>
  );
}
