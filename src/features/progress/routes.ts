/** Progress has three views on one page, picked with ?tab=. The first is the default. */
export const PROGRESS_TABS = [
  {
    id: "goals",
    label: "Goals",
    blurb: "For each course: the average you need on what is left, next to what you usually score.",
  },
  { id: "gpa", label: "GPA", blurb: "Your cumulative GPA, your honors lines and what you still need to reach them." },
  {
    id: "habits",
    label: "Habits",
    blurb: "How your scores change with when you hand work in and what kind of work it is.",
  },
] as const;
export type ProgressTabId = (typeof PROGRESS_TABS)[number]["id"];

export function progressTabOf(value: string | string[] | undefined): ProgressTabId {
  const raw = Array.isArray(value) ? value[0] : value;
  return PROGRESS_TABS.find((t) => t.id === raw)?.id ?? "goals";
}
