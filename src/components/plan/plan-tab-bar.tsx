"use client";

import { UrlTabs } from "@/components/app-shell/url-tabs";
import { PLAN_TABS } from "./plan-tabs";

/** The Plan tab bar (see UrlTabs). The panel below it has id "plan-tab-panel". */
export function PlanTabBar({ active }: { active: string }) {
  return <UrlTabs tabs={PLAN_TABS} active={active} ariaLabel="Plan tabs" idPrefix="plan-tab" />;
}
