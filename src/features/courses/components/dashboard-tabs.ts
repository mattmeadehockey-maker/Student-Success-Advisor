/**
 * The Dashboard's tabs. The id goes in the address (/courses?tab=month); a missing or unknown id shows Classes.
 * The last three are the plan that used to be its own page.
 */

export type DashboardTabId = "classes" | "week" | "month" | "semester";

export interface DashboardTab {
  id: DashboardTabId;
  label: string;
  blurb: string | null;
}

export const DASHBOARD_TABS: readonly DashboardTab[] = [
  { id: "classes", label: "Classes", blurb: null },
  { id: "week", label: "This week", blurb: "What to do in the next few days." },
  { id: "month", label: "This month", blurb: "The next four weeks: busy weeks, exams and when to start preparing." },
  { id: "semester", label: "This semester", blurb: "Where to push, where to protect and where to ease off." },
];

export function dashboardTabFromParam(value: string | string[] | undefined): DashboardTab {
  const id = Array.isArray(value) ? value[0] : value;
  return DASHBOARD_TABS.find((t) => t.id === id) ?? DASHBOARD_TABS[0];
}

/** True for the three plan tabs. */
export const isPlanTab = (tab: DashboardTab): boolean => tab.id !== "classes";
