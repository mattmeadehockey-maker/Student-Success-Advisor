import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { SettingsScreen } from "@/shared/settings/parts";
import { PlanSettingsForm } from "@/shared/settings/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getCurrentStudent } from "@/shared/data/courses";
import { suggestionStatus } from "@/features/planner/plan/service";

export const metadata: Metadata = { title: "Daily plan" };

export default function PlanSettingsPage() {
  return (
    <SettingsScreen title="Daily plan" description="How much study time one day can hold.">
      <Suspense fallback={<Loading label="your plan" />}>
        <PlanDetails />
      </Suspense>
    </SettingsScreen>
  );
}

async function PlanDetails() {
  const student = await getCurrentStudent();
  const subtasks = suggestionStatus(student.id);

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Daily study cap</CardTitle>
        <CardDescription className="text-xs">
          The most study time planned for one day; extra work rolls to the next day, but never past a due date. Time
          zone: {student.timezone}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <PlanSettingsForm dailyHoursCap={student.dailyHoursCap} />
        <p className="text-xs text-muted-foreground">
          {subtasks.source === "gemini" ? (
            <>
              Big items (over 3 hours or 10%+ of a grade) are split into steps suggested by Gemini ({subtasks.model}),
              once per item. Until Gemini answers, built-in templates are used.
            </>
          ) : (
            <>
              Big items (over 3 hours or 10%+ of a grade) are split into steps from built-in templates. Add your Gemini
              API key in Settings → Links & API connectors to have Gemini suggest steps specific to each item.
            </>
          )}
        </p>
        {subtasks.lastError && (
          <p role="alert" className="text-sm text-destructive">
            Last sub-task request failed: {subtasks.lastError}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
