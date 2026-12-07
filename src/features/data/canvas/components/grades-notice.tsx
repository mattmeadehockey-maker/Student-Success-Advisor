import Link from "next/link";
import { getStatisticsContext } from "@/shared/data/statistics";
import { formatDay, formatTime, ymdInTz } from "@/shared/lib/dates";
import type { GradesNotice } from "@/features/data/canvas/freshness";

/** One line, only when Canvas grades may be out of date; Settings → Links & API connectors has the details and the Sync button. */
function noticeText(n: GradesNotice, timeZone: string): string {
  if (n.kind === "never") return "Your Canvas grades haven't synced yet.";
  const when = n.at
    ? `${formatDay(ymdInTz(n.at, timeZone), { month: "short", day: "numeric" })}, ${formatTime(n.at, timeZone)}`
    : "";
  return n.kind === "failed"
    ? `The last Canvas sync failed (grades last updated ${when || "never"}).`
    : `Your Canvas grades were last updated ${when}.`;
}

/** Shown over Insights (as it was over Statistics) when the grades may be stale. Render inside <Suspense>. */
export async function StaleGradesNotice() {
  const ctx = await getStatisticsContext(undefined);
  if (!ctx.gradesNotice) return null;
  return (
    <p role="status" className="-mt-2 mb-3 text-xs text-amber-700 dark:text-amber-500">
      {noticeText(ctx.gradesNotice, ctx.timeZone)}{" "}
      <Link href="/settings/connections#links" className="underline underline-offset-4">
        Sync in Settings
      </Link>
    </p>
  );
}
