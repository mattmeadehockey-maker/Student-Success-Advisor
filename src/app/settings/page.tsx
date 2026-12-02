import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CanvasLinkSelect, SyncNowButton } from "@/components/canvas/canvas-controls";
import { CourseSettingsForm, PlanSettingsForm } from "@/components/settings/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import Link from "next/link";
import { getCanvasSettings } from "@/lib/data/canvas";
import { getCourseBundles, getCurrentStudent } from "@/lib/data/courses";
import { scaleFor } from "@/lib/db/mappers";
import { integrationStatus, type IntegrationState } from "@/lib/env";
import { suggestionStatus } from "@/lib/plan/service";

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
  const subtasks = suggestionStatus();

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
          <CanvasSync studentId={student.id} timeZone={student.timezone} />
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
            The most study time the daily plan schedules in one day; extra work rolls to the next day, but never past a
            deadline. Time zone: {student.timezone}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PlanSettingsForm dailyHoursCap={student.dailyHoursCap} />
          <p className="text-sm text-muted-foreground">
            {subtasks.source === "claude" ? (
              <>
                Big items (over 3 hours or 10%+ of a grade) are split into steps suggested by Claude ({subtasks.model}),
                once per item. Until Claude answers, built-in templates are used.
              </>
            ) : (
              <>
                Big items (over 3 hours or 10%+ of a grade) are split into steps from built-in templates. Add
                ANTHROPIC_API_KEY to have Claude suggest steps specific to each item.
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
    </div>
  );
}

function formatWhen(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
}

async function CanvasSync({ studentId, timeZone }: { studentId: string; timeZone: string }) {
  const view = await getCanvasSettings(studentId);
  if (!view.configured.api && !view.configured.ics) {
    return (
      <p className="pt-3 text-xs text-muted-foreground">
        Add a token or a calendar feed URL to turn on syncing. The README explains how to get each one.
      </p>
    );
  }
  const takenBy = new Map(view.localCourses.map((l) => [l.id, l.canvasCourseId]));
  const locals = view.localCourses.map((l) => ({ id: l.id, code: l.code, name: l.name, takenBy: takenBy.get(l.id) ?? null }));

  return (
    <div className="space-y-4 pt-4">
      <div className="space-y-1 text-sm">
        {view.sources.map((s) => (
          <p key={s.source} className="flex flex-wrap gap-x-2">
            <span className="font-medium">{s.label}:</span>
            <span className="text-muted-foreground">
              {s.lastSyncedAt ? `last synced ${formatWhen(s.lastSyncedAt, timeZone)}` : "not synced yet"}
            </span>
            {s.lastError && (
              <span role="alert" className="text-destructive">
                Last attempt failed: {s.lastError}
              </span>
            )}
          </p>
        ))}
        <p className="text-xs text-muted-foreground">Syncs automatically when you open the app and the data is over 6 hours old.</p>
      </div>
      <SyncNowButton />
      {view.openReviews > 0 && (
        <p className="text-sm">
          <Link href="/" className="font-medium underline underline-offset-4">
            {view.openReviews} item{view.openReviews === 1 ? "" : "s"} need{view.openReviews === 1 ? "s" : ""} review on Today
          </Link>
        </p>
      )}
      {view.canvasCourses.length > 0 ? (
        <div>
          <h3 className="mb-1 text-sm font-medium">Canvas courses</h3>
          <p className="mb-2 text-xs text-muted-foreground">
            Only linked courses sync. Link each Canvas course to one of yours, create a new course from it, or ignore it.
          </p>
          <ul className="divide-y">
            {view.canvasCourses.map((c) => (
              <li key={c.canvasCourseId} className="flex flex-col gap-2 py-2.5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[c.courseCode !== c.name ? c.courseCode : null, c.termName].filter(Boolean).join(" · ") || "Canvas course"}
                  </p>
                </div>
                <CanvasLinkSelect
                  canvasCourseId={c.canvasCourseId}
                  current={c.linkedTo ?? (c.ignored ? "ignore" : "none")}
                  suggestion={c.suggestion}
                  localCourses={locals}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Press Sync now to see your Canvas courses.</p>
      )}
    </div>
  );
}
