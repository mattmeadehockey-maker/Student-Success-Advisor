import { getStatisticsContext } from "@/lib/data/statistics";
import { gradebookAudit } from "@/lib/stats/audit";
import { StatsTabs } from "./stats-tabs";

/** The tab bar with the count of open flags on "Error check". Shows the plain bar until the count loads. */
export async function StatsTabBar({ active, semesterId }: { active: string; semesterId: string | undefined }) {
  const ctx = await getStatisticsContext(semesterId);
  const audit = gradebookAudit(ctx.courses, {
    timeZone: ctx.timeZone,
    semesterStart: ctx.semesterStart,
    now: new Date(),
  });
  return <StatsTabs active={active} counts={{ errors: audit.findings.length }} />;
}
