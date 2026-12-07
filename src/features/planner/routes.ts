/**
 * The Planner's tabs, each its own page: the Calendar (where /planner opens), the Plan (a week, month or semester
 * view on one page) and Insights (trends and what drives your grades, moved here from their own menu item).
 */
export const PLANNER_TABS = [
  { href: "/planner/calendar", label: "Calendar" },
  { href: "/planner/plan", label: "Plan" },
  { href: "/planner/insights", label: "Insights" },
] as const;

/** The Plan page's views, in order. The first is the default. */
export const PLAN_VIEWS = [
  { id: "week", label: "This week", blurb: "What to do in the next few days." },
  { id: "month", label: "This month", blurb: "The next four weeks: busy weeks, exams and when to start preparing." },
  { id: "semester", label: "This semester", blurb: "Where to push, where to protect and where to ease off." },
] as const;
export type PlanViewId = (typeof PLAN_VIEWS)[number]["id"];

export function planViewOf(value: string | string[] | undefined): PlanViewId {
  const raw = Array.isArray(value) ? value[0] : value;
  return PLAN_VIEWS.find((v) => v.id === raw)?.id ?? "week";
}

/** Where each plan view lives, for links from other pages. */
export const PLAN_HREF: Record<PlanViewId, string> = {
  week: "/planner/plan?view=week",
  month: "/planner/plan?view=month",
  semester: "/planner/plan?view=semester",
};
