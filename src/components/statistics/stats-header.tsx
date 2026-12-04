import { PageHeader } from "@/components/app-shell/page-header";
import { getStatisticsContext } from "@/lib/data/statistics";
import { formatDay, formatTime, ymdInTz } from "@/lib/dates";
import { JournalButton } from "./journal-dialog";
import { ScopePicker } from "./scope-picker";
import { SemesterPicker } from "./semester-picker";

export const STATISTICS_DESCRIPTION = "Where you stand, what moves your grades, and how to reach your targets.";

/** "Canvas last synced Dec 3, 4:20 PM", or that it never has. */
function syncLabel(at: Date | null, timeZone: string): string {
  if (!at) return "Not synced with Canvas yet";
  const day = formatDay(ymdInTz(at, timeZone), { month: "short", day: "numeric" });
  return `Canvas last synced ${day}, ${formatTime(at, timeZone)}`;
}

/**
 * Title, semester picker, last Canvas sync, and the button that opens the journal entry box.
 */
export async function StatsHeader({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  return (
    <PageHeader
      title="Statistics"
      description={STATISTICS_DESCRIPTION}
      actions={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ScopePicker scope={ctx.scope} />
          {ctx.scope === "this" && <SemesterPicker semesters={ctx.semesters} selectedId={ctx.selected?.id ?? null} />}
          <span className="text-xs text-muted-foreground">{syncLabel(ctx.lastSyncedAt, ctx.timeZone)}</span>
          <JournalButton
            courses={ctx.allCourses}
            currentSemesterId={ctx.selected?.id ?? null}
            timeZone={ctx.timeZone}
          />
        </div>
      }
    />
  );
}
