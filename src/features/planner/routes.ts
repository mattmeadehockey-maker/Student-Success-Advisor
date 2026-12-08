/**
 * The Planner's tabs, each its own page: the Calendar (where /planner opens), the Plan (a week, month or semester
 * view on one page) and Insights (trends and what drives your grades, moved here from their own menu item).
 */
export const PLANNER_TABS = [
  { href: "/planner/calendar", label: "Calendar" },
  { href: "/planner/plan", label: "Plan" },
] as const;

/** The Plan page's views, in order. The first is the default. */
export const PLAN_VIEWS = [
  { id: "week", label: "This week", blurb: "What to do in the next few days." },
  { id: "semester", label: "Semester", blurb: "Busy weeks, exams and where to push or ease off." },
] as const;
export type PlanViewId = (typeof PLAN_VIEWS)[number]["id"];

export function planViewOf(value: string | string[] | undefined): PlanViewId {
  const raw = Array.isArray(value) ? value[0] : value;
  // The old "month" view lives inside the semester view now.
  if (raw === "month") return "semester";
  return PLAN_VIEWS.find((v) => v.id === raw)?.id ?? "week";
}

/** Where each plan view lives, for links from other pages. */
export const PLAN_HREF: Record<PlanViewId, string> = {
  week: "/planner/plan?view=week",
  semester: "/planner/plan?view=semester",
};
