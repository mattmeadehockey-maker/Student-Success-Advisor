/**
 * The Statistics page's tabs, in order. The tab bar and the page both read this list. The id is what
 * goes in the address (/statistics?tab=patterns); a missing or unknown id shows Summary.
 */

export interface StatsTab {
  id: string;
  label: string;
  /** One line under the tab bar saying what the tab answers. */
  blurb: string;
}

export const STATS_TABS: readonly StatsTab[] = [
  { id: "summary", label: "Summary", blurb: "The most important things to know right now." },
  { id: "standing", label: "Current standing", blurb: "Where each class stands today." },
  { id: "trends", label: "Trends", blurb: "How your grades changed over the semester." },
  { id: "patterns", label: "Patterns", blurb: "What moves your scores up or down." },
  { id: "lost-points", label: "Lost points", blurb: "Where you lose the most points." },
  { id: "targets", label: "Grade targets", blurb: "What it takes to reach the next letter or your GPA goal." },
  { id: "errors", label: "Error check", blurb: "Possible mistakes in your grades worth double-checking." },
  { id: "journal", label: "Journal", blurb: "Notes about your weeks, shown on the charts." },
];

export const DEFAULT_TAB = "summary";

/** The tab an address asks for, falling back to Summary. */
export function tabFromParam(value: string | string[] | undefined): StatsTab {
  const id = Array.isArray(value) ? value[0] : value;
  return STATS_TABS.find((t) => t.id === id) ?? STATS_TABS[0];
}

/** The tab's label, with a count in brackets when it has one ("Error check (2)"). */
export function tabLabel(tab: StatsTab, counts: Partial<Record<string, number>> = {}): string {
  const n = counts[tab.id];
  return n && n > 0 ? `${tab.label} (${n})` : tab.label;
}
