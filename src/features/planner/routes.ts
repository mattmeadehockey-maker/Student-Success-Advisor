/**
 * The Planner's tabs, each its own page, in order. Focus is the Planner's own address. The plan tabs (This week,
 * This month, This semester) used to be Dashboard tabs (/courses?tab=week…); the Calendar used to be at /.
 */
export const PLANNER_TABS = [
  { href: "/planner", label: "Focus", exact: true },
  { href: "/planner/week", label: "This week" },
  { href: "/planner/month", label: "This month" },
  { href: "/planner/semester", label: "This semester" },
  { href: "/planner/calendar", label: "Calendar" },
] as const;

/** What each plan page is for, shown under the tabs. */
export const PLAN_BLURB = {
  week: "What to do in the next few days.",
  month: "The next four weeks: busy weeks, exams and when to start preparing.",
  semester: "Where to push, where to protect and where to ease off.",
} as const;
