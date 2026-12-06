import { PageHeader } from "@/shared/app-shell/page-header";
import { getStatisticsContext } from "@/shared/data/statistics";
import Link from "next/link";
import { formatDay, formatTime, ymdInTz } from "@/shared/lib/dates";
import type { GradesNotice } from "@/features/data/canvas/freshness";
import { SemesterPicker } from "@/shared/components/semester-picker";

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
 * Title, the one semester dropdown, and (only when grades may be stale) a one-line notice.
 */
export async function StatsHeader({ semesterId }: { semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  return (
    <>
      <PageHeader
        title="Statistics"
        actions={<SemesterPicker semesters={ctx.semesters} selectedId={ctx.selected?.id ?? null} scope={ctx.scope} />}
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
