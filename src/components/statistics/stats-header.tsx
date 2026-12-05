import { PageHeader } from "@/components/app-shell/page-header";
import { getStatisticsContext } from "@/lib/data/statistics";
import Link from "next/link";
import { formatDay, formatTime, ymdInTz } from "@/lib/dates";
import type { GradesNotice } from "@/lib/canvas/freshness";
import { JournalButton } from "./journal-dialog";
import { ScopePicker } from "./scope-picker";
import { SemesterPicker } from "./semester-picker";

export const STATISTICS_DESCRIPTION = "Where you stand, what moves your grades, and how to reach your targets.";

/** One line, only when Canvas grades may be out of date; Settings → Canvas has the details and the Sync button. */
function noticeText(n: GradesNotice, timeZone: string): string {
  if (n.kind === "never") return "Your Canvas grades haven't synced yet.";
  const when = n.at
    ? `${formatDay(ymdInTz(n.at, timeZone), { month: "short", day: "numeric" })}, ${formatTime(n.at, timeZone)}`
    : "";
  return n.kind === "failed"
    ? `The last Canvas sync failed (grades last updated ${when || "never"}).`
    : `Your Canvas grades were last updated ${when}.`;
}

/**
 * Title, semester picker, last Canvas sync, and the button that opens the journal entry box.
 */
export async function StatsHeader({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  return (
    <>
      <PageHeader
        title="Statistics"
        description={STATISTICS_DESCRIPTION}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ScopePicker scope={ctx.scope} />
            {ctx.scope === "this" && <SemesterPicker semesters={ctx.semesters} selectedId={ctx.selected?.id ?? null} />}
            <JournalButton
              courses={ctx.allCourses}
              currentSemesterId={ctx.selected?.id ?? null}
              timeZone={ctx.timeZone}
            />
          </div>
        }
      />
      {ctx.gradesNotice && (
        <p role="status" className="-mt-2 mb-3 text-xs text-amber-700 dark:text-amber-500">
          {noticeText(ctx.gradesNotice, ctx.timeZone)}{" "}
          <Link href="/settings/canvas" className="underline underline-offset-4">
            Sync in Settings
          </Link>
        </p>
      )}
    </>
  );
}
