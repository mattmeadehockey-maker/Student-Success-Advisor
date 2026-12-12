import Link from "next/link";
import { CanvasLinkSelect, SyncNowButton } from "@/features/data/canvas/components/canvas-controls";
import { CanvasConnectionForm } from "@/features/data/canvas/components/connection-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { getCanvasSettings } from "@/features/data/data/canvas";
import { getCurrentStudent } from "@/shared/data/courses";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { FoundCourses } from "@/features/data/canvas/components/found-courses";
import { foundCourses } from "@/features/data/canvas/links";
import { db } from "@/shared/db/client";

/** Settings → School site: the course-site calendar link, then its sync status and course links. */
function formatWhen(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export async function CourseSiteSection() {
  const student = await getCurrentStudent();
  const status = canvasConnectionStatus(student.id);

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Connect your school site</CardTitle>
          <CardDescription className="text-xs">Pick your site, follow the steps, and paste the link.</CardDescription>
        </CardHeader>
        <CardContent>
          <CanvasConnectionForm view={status} />
        </CardContent>
      </Card>
      <FoundCoursesCard studentId={student.id} />
      <CanvasSync studentId={student.id} timeZone={student.timezone} />
    </>
  );
}

async function CanvasSync({ studentId, timeZone }: { studentId: string; timeZone: string }) {
  const view = await getCanvasSettings(studentId);
  if (!view.configured.api && !view.configured.ics) {
    return (
      <p className="text-sm text-muted-foreground">
        Paste your calendar link above and your courses and due dates come in.
      </p>
    );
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
        <CardTitle>Updates</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1 text-sm">
          {view.sources.map((s) => (
            <p key={s.source} className="flex flex-wrap gap-x-2">
              <span className="font-medium">{s.label}:</span>
              <span className="text-muted-foreground">
                {s.lastSyncedAt ? `last checked ${formatWhen(s.lastSyncedAt, timeZone)}` : "not checked yet"}
              </span>
              {s.lastError && (
                <span role="alert" className="text-destructive">
                  Last check didn&apos;t work: {s.lastError}
                </span>
              )}
            </p>
          ))}
          {!view.configured.api && (
            <p className="text-xs text-muted-foreground">
              Scores don&apos;t come in on their own: only Canvas can send them, with your Canvas key. The calendar
              link brings in due dates. To add scores without a key, open a course, go to Assignments and upload a
              screenshot of your Grades page.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Checks for new due dates by itself when you open the app, at most every 6 hours.
          </p>
        </div>
        <SyncNowButton />
        {view.openReviews > 0 && (
          <p className="text-sm">
            <Link href="/calendar" className="font-medium underline underline-offset-4">
              {view.openReviews} item{view.openReviews === 1 ? "" : "s"} need
              {view.openReviews === 1 ? "s" : ""} review on the Calendar
            </Link>
          </p>
        )}
        {view.canvasCourses.length > 0 ? (
          <div>
            <h3 className="mb-1 text-sm font-medium">Every course on your school site</h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Only courses matched to one of yours bring in due dates. Change a match here, or leave a course out.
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
          <p className="text-xs text-muted-foreground">
            Press Check for updates to see the courses on your school site.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/** "We found these courses": shown while the school site offers courses that aren't added or left out yet. */
function FoundCoursesCard({ studentId }: { studentId: string }) {
  const found = foundCourses(db, studentId);
  if (found.length === 0) return null;
  return (
    <Card size="sm" id="found">
      <CardHeader>
        <CardTitle>
          We found {found.length} course{found.length === 1 ? "" : "s"} on your school site
        </CardTitle>
        <CardDescription className="text-xs">
          Untick anything that isn&apos;t a class you&apos;re taking. The ticked ones become your courses and their due
          dates come in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FoundCourses found={found} compact />
      </CardContent>
    </Card>
  );
}
