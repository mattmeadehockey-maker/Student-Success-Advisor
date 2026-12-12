/**
 * Gradebook has three views on one page, picked with ?tab=. The first is the default. The old Habits tab became the
 * Advisor's daily habit; its address redirects to GPA (next.config.ts).
 */
export const GRADEBOOK_TABS = [
  { id: "courses", label: "Courses", blurb: "Your courses by semester: where each stands and what is next." },
  { id: "gpa", label: "GPA", blurb: "Your cumulative GPA, your honors lines and what you still need to reach them." },
  { id: "degree", label: "Degree", blurb: "Every degree requirement: done, in progress or still needed." },
] as const;
export type GradebookTabId = (typeof GRADEBOOK_TABS)[number]["id"];

export function gradebookTabOf(value: string | string[] | undefined): GradebookTabId {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "habits") return "gpa";
  return GRADEBOOK_TABS.find((t) => t.id === raw)?.id ?? "courses";
}
