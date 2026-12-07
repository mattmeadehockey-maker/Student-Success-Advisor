import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { CanvasLinkSelect, SyncNowButton } from "@/features/data/canvas/components/canvas-controls";
import { CanvasConnectionForm } from "@/features/data/canvas/components/connection-form";
import { SettingsScreen } from "@/shared/settings/parts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getCanvasSettings } from "@/features/data/data/canvas";
import { getCurrentStudent } from "@/shared/data/courses";
import { canvasConnectionStatus } from "@/features/data/canvas/config";

export const metadata: Metadata = { title: "Course site" };

export default function CanvasSettingsPage() {
  return (
    <SettingsScreen
      title="Course site"
      description="Connect Canvas, Moodle, Blackboard, Brightspace or any calendar so your due dates come in on their own."
    >
      <Suspense fallback={<Loading label="your course site" />}>
        <CanvasDetails />
      </Suspense>
    </SettingsScreen>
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

async function CanvasDetails() {
  const student = await getCurrentStudent();
  const status = canvasConnectionStatus(student.id);

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Connection</CardTitle>
          <CardDescription className="text-xs">
            Pick your site, follow the steps, and paste the link. Nothing to edit in files or restart.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CanvasConnectionForm view={status} />
        </CardContent>
      </Card>
      <CanvasSync studentId={student.id} timeZone={student.timezone} />
    </>
  );
}

async function CanvasSync({ studentId, timeZone }: { studentId: string; timeZone: string }) {
  const view = await getCanvasSettings(studentId);
  if (!view.configured.api && !view.configured.ics) {
    return <p className="text-sm text-muted-foreground">Paste a calendar feed link above to turn on syncing.</p>;
  }
  const takenBy = new Map(view.localCourses.map((l) => [l.id, l.canvasCourseId]));
  const locals = view.localCourses.map((l) => ({
    id: l.id,
    // The display name with the official code beside it, so a course is still easy to match with Canvas.
    code: l.officialCode === l.code ? l.code : `${l.code} (${l.officialCode})`,
    name: l.name,
    takenBy: takenBy.get(l.id) ?? null,
  }));

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Syncing</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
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
          {!view.configured.api && (
            <p className="text-xs text-muted-foreground">
              Scores don&apos;t update from your course site (only Canvas with a token can). The calendar feed brings in
              due dates.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Syncs automatically when you open the app and the data is over 6 hours old.
          </p>
        </div>
        <SyncNowButton />
        {view.openReviews > 0 && (
          <p className="text-sm">
            <Link href="/planner/calendar" className="font-medium underline underline-offset-4">
              {view.openReviews} item{view.openReviews === 1 ? "" : "s"} need
              {view.openReviews === 1 ? "s" : ""} review on the Calendar
            </Link>
          </p>
        )}
        {view.canvasCourses.length > 0 ? (
          <div>
            <h3 className="mb-1 text-sm font-medium">Courses found</h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Only linked courses sync. Link each course found to one of yours, create a new course from it, or ignore
              it.
            </p>
            <ul className="divide-y">
              {view.canvasCourses.map((c) => (
                <li key={c.canvasCourseId} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[c.courseCode !== c.name ? c.courseCode : null, c.termName].filter(Boolean).join(" · ") ||
                        "Course"}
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
          <p className="text-xs text-muted-foreground">Press Sync now to see the courses in your calendar.</p>
        )}
      </CardContent>
    </Card>
  );
}
