/**
 * The Statistics page's tabs, in order. The tab bar and the page both read this list. The id is what
 * goes in the address (/insights/statistics?tab=costs); a missing or unknown id shows Overview.
 */

export interface StatsTab {
  id: string;
  label: string;
}

export const STATS_TABS: readonly StatsTab[] = [
  { id: "summary", label: "Overview" },
  { id: "trends", label: "Trends" },
  { id: "costs", label: "Where you lose points" },
  { id: "habits", label: "What affects your scores" },
  { id: "targets", label: "Targets" },
  { id: "checks", label: "Checks" },
];

export const DEFAULT_TAB = "summary";

/**
 * Tabs that were merged or renamed. Old links (Plan's "See the stat", bookmarks) still land in the right place, and
 * the box anchors (#busy-weeks and so on) are unchanged.
 */
const RENAMED: Record<string, string> = {
  standing: "summary",
  patterns: "habits",
  "lost-points": "costs",
  errors: "checks",
  journal: "summary",
};

/** The tab an address asks for, falling back to Overview. */
export function tabFromParam(value: string | string[] | undefined): StatsTab {
  const raw = Array.isArray(value) ? value[0] : value;
  const id = raw !== undefined ? (RENAMED[raw] ?? raw) : undefined;
  return STATS_TABS.find((t) => t.id === id) ?? STATS_TABS[0];
}

/** The tab's label, with a count in brackets when it has one ("Checks (2)"). */
export function tabLabel(tab: StatsTab, counts: Partial<Record<string, number>> = {}): string {
  const n = counts[tab.id];
  return n && n > 0 ? `${tab.label} (${n})` : tab.label;
}
