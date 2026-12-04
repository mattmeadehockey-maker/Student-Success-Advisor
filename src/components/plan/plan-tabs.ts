/** The Plan page's tabs. The id goes in the address (/plan?tab=month); a missing or unknown id shows This week. */

export interface PlanTab {
  id: "week" | "month" | "semester";
  label: string;
  blurb: string;
}

export const PLAN_TABS: readonly PlanTab[] = [
  { id: "week", label: "This week", blurb: "What to do in the next few days." },
  { id: "month", label: "This month", blurb: "The next four weeks: busy weeks, exams and when to start preparing." },
  { id: "semester", label: "This semester", blurb: "Where to push, where to protect and where to ease off." },
];

export function planTabFromParam(value: string | string[] | undefined): PlanTab {
  const id = Array.isArray(value) ? value[0] : value;
  return PLAN_TABS.find((t) => t.id === id) ?? PLAN_TABS[0];
}
