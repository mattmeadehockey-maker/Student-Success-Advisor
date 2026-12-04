"use client";

import { UrlTabs } from "@/components/app-shell/url-tabs";
import { STATS_TABS } from "./tabs";

/** The Statistics tab bar (see UrlTabs). The panel below it has id "stats-panel". */
export function StatsTabs({ active, counts }: { active: string; counts?: Partial<Record<string, number>> }) {
  return <UrlTabs tabs={STATS_TABS} active={active} ariaLabel="Statistics tabs" idPrefix="stats-tab" counts={counts} />;
}
