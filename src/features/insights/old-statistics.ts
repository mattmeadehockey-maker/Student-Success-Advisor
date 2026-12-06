/**
 * Where the old Statistics page's tabs and boxes live now. Statistics (/statistics, later /insights/statistics) had
 * six tabs in the address (?tab=costs); every section moved to a page of its own in the reorganisation. The redirects
 * in next.config.ts and the plan advice's "See the stat" links both read this, so old bookmarks and links land on the
 * box they meant. Plain data with relative imports only: next.config.ts imports it.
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
  trends: "/insights/trends",
  costs: "/insights/lost-points",
  habits: "/insights/drivers",
  targets: "/planner",
  checks: "/data",
};

/** With All semesters, the tabs that have a career view go to it; the rest to their usual page. */
export const OLD_TAB_PAGE_ALL: Record<OldStatsTab, string> = {
  ...OLD_TAB_PAGE,
  summary: "/insights/trends",
};

/** Boxes that did not move with the rest of their old tab. */
const BOX_PAGE: Record<string, string> = {
  "quiz-vs-exam": "/insights/drivers", // Exam warning: was on Where you lose points, now a driver
  "worth-most": "/planner", // was on Overview
  "where-headed": "/planner", // was on Overview
  "personal-bests": "/insights/records",
};

/** The new address of a box on an old tab: its page, then the box's anchor. */
export function oldStatsHref(tab: string, boxId?: string): string {
  const page = (boxId && BOX_PAGE[boxId]) ?? OLD_TAB_PAGE[oldStatsTab(tab)];
  return boxId ? `${page}#${boxId}` : page;
}

interface QueryHas {
  type: "query";
  key: string;
  value?: string;
}

/**
 * The redirects for the retired Statistics page, at both of its old addresses: each `?tab=` (old and older ids) goes
 * to its new page, All semesters to the career views, and a bare address to Home. The query string carries over.
 */
export function oldStatsRedirects(): { source: string; has?: QueryHas[]; destination: string; permanent: false }[] {
  const ids = [...OLD_STATS_TABS, ...Object.keys(RENAMED)];
  const all: QueryHas = { type: "query", key: "scope", value: "all" };
  return ["/statistics", "/insights/statistics"].flatMap((source) => [
    ...ids.flatMap((id) => {
      const tab: QueryHas = { type: "query", key: "tab", value: id };
      return [
        { source, has: [tab, all], destination: OLD_TAB_PAGE_ALL[oldStatsTab(id)], permanent: false as const },
        { source, has: [tab], destination: OLD_TAB_PAGE[oldStatsTab(id)], permanent: false as const },
      ];
    }),
    { source, has: [all], destination: OLD_TAB_PAGE_ALL.summary, permanent: false as const },
    { source, destination: OLD_TAB_PAGE.summary, permanent: false as const },
  ]);
}
