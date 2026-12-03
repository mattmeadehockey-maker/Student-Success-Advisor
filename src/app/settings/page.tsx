import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, NoData } from "@/components/app-shell/no-data";
import { PageHeader } from "@/components/app-shell/page-header";
import { CanvasLinkSelect, SyncNowButton } from "@/components/canvas/canvas-controls";
import { CourseSettingsForm, PlanSettingsForm } from "@/components/settings/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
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
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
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
    <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
      <div className="flex min-h-0 flex-col gap-3">
        <Card size="sm" className="min-h-0 shrink">
          <CardHeader>
            <CardTitle>Canvas</CardTitle>
            <CardDescription className="text-xs short:hidden">
              Set in <code className="rounded bg-muted px-1 py-0.5">.env.local</code>, then restart the app. The token
              and feed URL stay on the server; this page only shows whether they&apos;re set. Both are optional.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-col">
            <ScrollArea label="Canvas connection and courses" rows="li" innerClassName="divide-y">
              <StatusRow label="Canvas URL (CANVAS_BASE_URL)" state={status.canvasBaseUrl} detail={status.canvasHost} />
              <StatusRow label="API token (CANVAS_TOKEN)" state={status.canvasToken} />
              <StatusRow label="Calendar feed URL (CANVAS_ICS_URL)" state={status.icsFeed} />
              <CanvasSync studentId={student.id} timeZone={student.timezone} />
            </ScrollArea>
          </CardContent>
        </Card>

        <Card size="sm" className="shrink-0">
          <CardHeader>
            <CardTitle>Syllabus reading</CardTitle>
            <CardDescription className="text-xs short:hidden">
              Uploaded syllabi are read by Claude through Anthropic&apos;s API. The key stays on the server.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            <StatusRow label="API key (ANTHROPIC_API_KEY)" state={status.anthropicKey} />
            <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
              <span>Model (ANTHROPIC_MODEL)</span>
              <code className="text-muted-foreground">{status.anthropicModel}</code>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex min-h-0 flex-col gap-3">
        <Card size="sm" className="min-h-0 shrink">
          <CardHeader>
            <CardTitle>Courses</CardTitle>
            <CardDescription className="text-xs short:hidden">
              Pick a letter target, or Pass / Fail and the lowest percent that passes. Open Grade scale to enter the
              cutoffs your syllabus uses. The term start turns dates like &ldquo;Week 7&rdquo; into real dates.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-col">
            <ScrollArea label="Course targets" rows="form" innerClassName="divide-y">
              {bundles.map((b) => (
                <CourseSettingsForm
                  key={b.id}
                  course={{
                    id: b.id,
                    code: b.code,
                    name: b.name,
                    color: b.color,
                    targetGrade: b.targetGrade,
                    passingPercent: b.passingPercent,
                    termStartDate: b.termStartDate,
                    letters: scaleFor(b.scale),
                    gradingMode: b.gradingMode,
                    categories: [...b.categories]
                      .sort((x, y) => x.position - y.position)
                      .map((c) => ({ id: c.id, name: c.name, weight: c.weight, dropLowest: c.dropLowest })),
                  }}
                />
              ))}
            </ScrollArea>
          </CardContent>
        </Card>

        <Card size="sm" className="shrink-0">
          <CardHeader>
            <CardTitle>Daily plan</CardTitle>
            <CardDescription className="text-xs short:hidden">
              The most study time planned for one day; extra work rolls to the next day, but never past a deadline. Time
              zone: {student.timezone}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <PlanSettingsForm dailyHoursCap={student.dailyHoursCap} />
            <p className="text-xs text-muted-foreground">
              {subtasks.source === "claude" ? (
                <>
                  Big items (over 3 hours or 10%+ of a grade) are split into steps suggested by Claude ({subtasks.model}
                  ), once per item. Until Claude answers, built-in templates are used.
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
    </div>
  );
}

function formatWhen(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

async function CanvasSync({ studentId, timeZone }: { studentId: string; timeZone: string }) {
  const view = await getCanvasSettings(studentId);
  if (!view.configured.api && !view.configured.ics) {
    return (
      <p className="pt-2 text-xs text-muted-foreground">
        Add a token or a calendar feed URL to turn on syncing. The README explains how to get each one.
      </p>
    );
  }
  const takenBy = new Map(view.localCourses.map((l) => [l.id, l.canvasCourseId]));
  const locals = view.localCourses.map((l) => ({
    id: l.id,
    code: l.code,
    name: l.name,
    takenBy: takenBy.get(l.id) ?? null,
  }));

  return (
    <div className="space-y-3 pt-3">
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
        <p className="text-xs text-muted-foreground">
          Syncs automatically when you open the app and the data is over 6 hours old.
        </p>
      </div>
      <SyncNowButton />
      {view.openReviews > 0 && (
        <p className="text-sm">
          <Link href="/" className="font-medium underline underline-offset-4">
            {view.openReviews} item{view.openReviews === 1 ? "" : "s"} need
            {view.openReviews === 1 ? "s" : ""} review on Today
          </Link>
        </p>
      )}
      {view.canvasCourses.length > 0 ? (
        <div>
          <h3 className="mb-1 text-sm font-medium">Canvas courses</h3>
          <p className="mb-2 text-xs text-muted-foreground">
            Only linked courses sync. Link each Canvas course to one of yours, create a new course from it, or ignore
            it.
          </p>
          <ul className="divide-y">
            {view.canvasCourses.map((c) => (
              <li key={c.canvasCourseId} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0 text-sm">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {[c.courseCode !== c.name ? c.courseCode : null, c.termName].filter(Boolean).join(" · ") ||
                      "Canvas course"}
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
