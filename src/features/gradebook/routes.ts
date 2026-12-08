/** Gradebook has three views on one page, picked with ?tab=. The first is the default. */
export const GRADEBOOK_TABS = [
  { id: "courses", label: "Courses", blurb: "Your courses by semester: where each stands and what is next." },
  { id: "gpa", label: "GPA", blurb: "Your cumulative GPA, your honors lines and what you still need to reach them." },
  {
    id: "habits",
    label: "Habits",
    blurb: "How your scores change with when you hand work in and what kind of work it is.",
  },
] as const;
export type GradebookTabId = (typeof GRADEBOOK_TABS)[number]["id"];

export function gradebookTabOf(value: string | string[] | undefined): GradebookTabId {
  const raw = Array.isArray(value) ? value[0] : value;
  return GRADEBOOK_TABS.find((t) => t.id === raw)?.id ?? "courses";
}
