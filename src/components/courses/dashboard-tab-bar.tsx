"use client";

import { UrlTabs } from "@/components/app-shell/url-tabs";
import { DASHBOARD_TABS } from "./dashboard-tabs";

/** The Dashboard tab bar (see UrlTabs). The panel below it has id "dashboard-tab-panel". */
export function DashboardTabBar({ active }: { active: string }) {
  return <UrlTabs tabs={DASHBOARD_TABS} active={active} ariaLabel="Dashboard tabs" idPrefix="dashboard-tab" />;
}
