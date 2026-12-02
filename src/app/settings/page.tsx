import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CourseSettingsForm, PlanSettingsForm } from "@/components/settings/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCourseBundles, getCurrentStudent } from "@/lib/data/courses";
import { scaleFor } from "@/lib/db/mappers";
import { integrationStatus, type IntegrationState } from "@/lib/env";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Connections, targets and term dates." />
      <Suspense fallback={<Loading label="settings" />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

function StatusRow({ label, state, detail }: { label: string; state: IntegrationState; detail?: string | null }) {
  const icon =
    state === "ok" ? (
      <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
    ) : state === "invalid" ? (
      <XCircle className="size-4 text-destructive" aria-hidden />
    ) : (
      <CircleDashed className="size-4 text-muted-foreground" aria-hidden />
    );
  const text = state === "ok" ? (detail ?? "Configured") : state === "invalid" ? "Set, but not a valid URL" : "Not set";
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        {text}
      </span>
    </div>
  );
}

async function SettingsContent() {
  const student = await getCurrentStudent();
  if (!student) return <NoData />;
  const bundles = await getCourseBundles(student.id);
  const status = integrationStatus();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Canvas</CardTitle>
          <CardDescription>
            Set these in <code className="rounded bg-muted px-1 py-0.5">.env.local</code> and restart the dev server.
            The token and feed URL stay on the server; this page only shows whether they&apos;re set. Both connections are
            optional.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <StatusRow label="Canvas URL (CANVAS_BASE_URL)" state={status.canvasBaseUrl} detail={status.canvasHost} />
          <StatusRow label="API token (CANVAS_TOKEN)" state={status.canvasToken} />
          <StatusRow label="Calendar feed URL (CANVAS_ICS_URL)" state={status.icsFeed} />
          <p className="pt-3 text-xs text-muted-foreground">
            Syncing (the &ldquo;Sync now&rdquo; button and auto-sync) is built in section 5. The README will explain how to
            get a token and a calendar feed URL.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Syllabus reading</CardTitle>
          <CardDescription>Uploaded syllabi are read by Claude through Anthropic&apos;s API. The key stays on the server.</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <StatusRow label="API key (ANTHROPIC_API_KEY)" state={status.anthropicKey} />
          <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
            <span>Model (ANTHROPIC_MODEL)</span>
            <code className="text-muted-foreground">{status.anthropicModel}</code>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Courses</CardTitle>
          <CardDescription>
            Your target drives the on-track badge, the target calculator and Today&apos;s ranking. The term start date is
            used to turn syllabus dates like &ldquo;Week 7&rdquo; into real dates.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {bundles.map((b) => (
            <CourseSettingsForm
              key={b.id}
              course={{
                id: b.id,
                code: b.code,
                name: b.name,
                color: b.color,
                targetGrade: b.targetGrade,
                termStartDate: b.termStartDate,
                letters: scaleFor(b.scale),
              }}
            />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Daily plan</CardTitle>
          <CardDescription>
            The most study time the daily plan will schedule in one day; extra work rolls to the next day. Used by the plan
            engine (section 6). Time zone: {student.timezone}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PlanSettingsForm dailyHoursCap={student.dailyHoursCap} />
        </CardContent>
      </Card>
    </div>
  );
}
