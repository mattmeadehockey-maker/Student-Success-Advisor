/**
 * Where the old Statistics page's boxes live now. Statistics had six tabs (?tab=costs); the plan advice's "See the
 * stat" links still name a box by its old tab and anchor, and this says where that box is on the site today
 * (Insights and the Plan page are both inside the Planner).
 */

/** The old tab ids, in their old order. */
export const OLD_STATS_TABS = ["summary", "trends", "costs", "habits", "targets", "checks"] as const;
export type OldStatsTab = (typeof OLD_STATS_TABS)[number];

/** Tab ids that were merged or renamed even before the reorganisation; they still work. */
const RENAMED: Record<string, OldStatsTab> = {
  standing: "summary",
  patterns: "habits",
  "lost-points": "costs",
  errors: "checks",
  journal: "summary",
};

/** The old tab an address asked for, falling back to Overview (summary) as the old page did. */
export function oldStatsTab(value: string | string[] | undefined): OldStatsTab {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = raw !== undefined ? (RENAMED[raw] ?? raw) : undefined;
  return (OLD_STATS_TABS as readonly string[]).includes(id ?? "") ? (id as OldStatsTab) : "summary";
}

/** Each old tab's new page. Overview's headline strip went to Home. */
export const OLD_TAB_PAGE: Record<OldStatsTab, string> = {
  summary: "/",
  trends: "/planner/insights",
  costs: "/planner/insights",
  habits: "/planner/insights",
  targets: "/planner/plan?view=semester",
  checks: "/settings/connections",
};

/** Boxes that did not move with the rest of their old tab. */
const BOX_PAGE: Record<string, string> = {
  "quiz-vs-exam": "/planner/insights", // Exam warning: was on Where you lose points, now a driver
  "worth-most": "/planner/plan?view=semester", // was on Overview
  "where-headed": "/planner/plan?view=semester", // was on Overview
  "personal-bests": "/planner/insights",
};

/** The new address of a box on an old tab: its page, then the box's anchor. */
export function oldStatsHref(tab: string, boxId?: string): string {
  const page = (boxId && BOX_PAGE[boxId]) ?? OLD_TAB_PAGE[oldStatsTab(tab)];
  return boxId ? `${page}#${boxId}` : page;
}
