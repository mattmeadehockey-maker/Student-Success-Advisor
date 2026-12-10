import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { GradeScaleForm } from "@/shared/settings/grade-scale-form";
import { HonorsForm } from "@/shared/settings/honors-form";
import { CreditsForm } from "@/shared/settings/credits-form";
import { PriorGpaForm } from "@/shared/settings/prior-gpa-form";
import { SettingsScreen } from "@/shared/settings/parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { DEFAULT_SCALE_ROWS } from "@/shared/gpa";
import { studentScale } from "@/shared/data/gpa-store";
import { applyBabsonPreset } from "@/shared/settings/preset-actions";
import { babsonPlan } from "@/shared/settings/preset";
import { BABSON_PRESET, isBabsonSchool } from "@/shared/gpa/presets";
import { getProfile } from "@/features/home/lib/profile";
import { Button } from "@/shared/ui/button";
import { loadHistory } from "@/features/data/transcript/history";

export const metadata: Metadata = { title: "Grades and GPA" };

export default function GradingSettingsPage() {
  return (
    <SettingsScreen
      title="Grades and GPA"
      tip="How letters, GPA points and credits work at your school. It starts on a common US scale; change anything that's different."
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
  // Only for Babson students: everyone else would just see another school's rules.
  const plan = isBabsonSchool(getProfile(db, student.id).school) ? babsonPlan(db, student.id) : null;

  return (
    <>
      {plan && (
        <Card size="sm">
          <CardHeader>
            <CardTitle>Babson preset</CardTitle>
            <CardDescription className="text-xs">
              At Babson? Fill in the honors lines, the Dean&apos;s list and the 128 credits to graduate in one step.
              Your own lines stay; anything it would replace is marked below before you apply.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {plan.upToDate ? (
              <p className="text-sm text-muted-foreground">The Babson settings are already in place.</p>
            ) : (
              <form action={applyBabsonPreset} className="space-y-3">
                <ul className="divide-y rounded-md border text-sm">
                  {plan.changes.map((c) => (
                    <li key={c.what} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span>{c.what}</span>
                      <span className="text-muted-foreground">
                        {c.from} → <span className="font-medium text-foreground">{c.to}</span>
                        {c.overwrites && (
                          <span className="ml-2 text-amber-700 dark:text-amber-300">replaces yours</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <Button type="submit">Apply Babson preset</Button>
              </form>
            )}
            {BABSON_PRESET.notes.map((n) => (
              <p key={n} className="text-xs text-muted-foreground">
                {n}
              </p>
            ))}
          </CardContent>
        </Card>
      )}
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
          <CardTitle>Your GPA lines</CardTitle>
          <CardDescription className="text-xs">
            The GPAs that matter to you: Latin honors, a scholarship minimum, Dean&apos;s list, an internship cutoff.
            Each is measured against your cumulative GPA or each semester&apos;s, and Gradebook → GPA shows how safe you
            are. Start from the suggested honors, add your own, or remove them all.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <HonorsForm honors={student.honorsCutoffs} />
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Credits to graduate</CardTitle>
          <CardDescription className="text-xs">
            The total your degree needs: count every course, graded and pass/fail together. The GPA tab shows your
            credits earned out of this number.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreditsForm creditsRequired={student.creditsRequired} />
        </CardContent>
      </Card>
    </>
  );
}
