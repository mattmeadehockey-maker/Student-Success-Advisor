import Link from "next/link";
import path from "node:path";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { defaultDbPath } from "@/shared/db/connection";
import { CANVAS_AUTO_SYNC_AFTER_MS } from "@/shared/config";
import { formatDay } from "@/shared/lib/dates";
import { getCanvasSettings } from "@/features/data/data/canvas";
import { BACKUP_KEEP, listBackups } from "@/features/data/lib/backup";
import { SectionHeader } from "@/shared/components/section-header";

const LINK = "font-medium text-primary underline-offset-4 hover:underline";

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="ui-box text-sm">
      <SectionHeader id={`${id}-title`} title={title} className="mb-2" />
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function when(d: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

/**
 * Canvas sync and data health: when each source last synced (and any error), what is waiting for review, and how
 * complete the semester's data is. Read-only: syncing and linking courses stay in Settings → Links & API connectors.
 */
export async function SyncHealth({ semesterId }: { semesterId: string | undefined }) {
  const student = await getCurrentStudent();
  const [view, ctx] = await Promise.all([getCanvasSettings(student.id), getStatisticsContext(semesterId)]);
  const connected = view.configured.api || view.configured.ics;
  const unlinked = view.localCourses.filter((c) => !c.canvasCourseId).length;
  const noCredits = ctx.courses.filter((c) => c.gradedCredits === null).length;
  const hours = Math.round(CANVAS_AUTO_SYNC_AFTER_MS / 3_600_000);
  return (
    <Card id="canvas-sync" title="Course-site sync and data health">
      {connected ? (
        view.sources.map((s) => (
          <p key={s.source}>
            <span className="font-medium">{s.label}:</span>{" "}
            <span className="text-muted-foreground">
              {s.lastSyncedAt ? `last synced ${when(s.lastSyncedAt, ctx.timeZone)}` : "not synced yet"}
            </span>
            {s.lastError && (
              <span role="alert" className="block text-destructive">
                Last attempt failed: {s.lastError}
              </span>
            )}
          </p>
        ))
      ) : (
        <p className="text-muted-foreground">
          Your course site isn&apos;t connected, so due dates and grades are only what you enter.
        </p>
      )}
      <ul className="list-disc space-y-1 pl-5">
        <li>
          {ctx.selected?.name ?? "This semester"}: {ctx.courses.length} course{ctx.courses.length === 1 ? "" : "s"},{" "}
          {ctx.scoredCount} graded score{ctx.scoredCount === 1 ? "" : "s"}.
        </li>
        {noCredits > 0 && (
          <li>
            {noCredits} course{noCredits === 1 ? " has" : "s have"} no credits set, so{" "}
            {noCredits === 1 ? "it isn't" : "they aren't"} in your GPA.{" "}
            <Link href="/courses" className={LINK}>
              Set credits on Courses
            </Link>
          </li>
        )}
        {connected && unlinked > 0 && (
          <li>
            {unlinked} course{unlinked === 1 ? " isn't" : "s aren't"} linked to a Canvas course, so{" "}
            {unlinked === 1 ? "its" : "their"} grades don&apos;t sync.
          </li>
        )}
        {view.openReviews > 0 && (
          <li>
            <Link href="/planner/calendar" className={LINK}>
              {view.openReviews} Canvas item{view.openReviews === 1 ? " needs" : "s need"} review on the Calendar
            </Link>
          </li>
        )}
      </ul>
      <p className="text-xs text-muted-foreground">
        Canvas syncs by itself when you open the app and the data is over {hours} hours old.{" "}
        <Link href="/settings/connections#links" className={LINK}>
          Sync now or link courses in Settings → Links & API connectors
        </Link>
      </p>
    </Card>
  );
}

/** Backfill: earlier semesters come from a transcript, which is checked before anything is saved. */
export function BackfillCard() {
  return (
    <Card id="backfill" title="Fill in earlier semesters">
      <p className="text-muted-foreground">
        Import your transcript to add the semesters before you started using the app, so your cumulative GPA and the All
        semesters views are complete. You check every course before anything is saved.
      </p>
      <p>
        <Link href="/settings/connections#upload" className={LINK}>
          Import a transcript in Settings → Links & API connectors
        </Link>
      </p>
    </Card>
  );
}

/** What is backed up and how often. Read-only; restoring is done by whoever runs the app (docs/deploy.md). */
export function BackupCard() {
  const backups = listBackups(path.join(path.dirname(defaultDbPath()), "backups"));
  const latest = backups[0]?.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  return (
    <Card id="backups" title="Backups">
      <p className="text-muted-foreground">
        The app saves a full copy of its data once a day and keeps the newest {BACKUP_KEEP}. Your Canvas link, token and
        API keys are stored encrypted, so a copy can&apos;t reveal them.
      </p>
      <p>
        {latest
          ? `Latest copy: ${formatDay(latest, { month: "short", day: "numeric", year: "numeric" })} (${backups.length} kept).`
          : "No copy has been made on this computer yet."}{" "}
        <span className="text-muted-foreground">To restore one, ask whoever runs the app.</span>
      </p>
    </Card>
  );
}
