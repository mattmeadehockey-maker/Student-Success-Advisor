/** Calendar events that belong to no course show under this stand-in, so every item can carry a course. */
export const PERSONAL_COURSE = { id: "", code: "Personal", name: "Personal", color: "#64748b" } as const;

/** The labels an event can wear when it belongs to no course: a name and a colour each. */
export const EVENT_LABEL_INFO = {
  personal: { label: "Personal", color: "#64748b" },
  work: { label: "Work", color: "#0d9488" },
  club: { label: "Club", color: "#7c3aed" },
  appointment: { label: "Appointment", color: "#db2777" },
  travel: { label: "Travel", color: "#ea580c" },
} as const;
export type EventLabel = keyof typeof EVENT_LABEL_INFO;

/** The stand-in "course" a labelled event shows under. */
export function labelCourse(label: string | null) {
  const info = EVENT_LABEL_INFO[(label ?? "personal") as EventLabel] ?? EVENT_LABEL_INFO.personal;
  return { id: "", code: info.label, name: info.label, color: info.color };
}

/** Where a course item links: its course page, or nowhere for a personal event. */
export const courseHref = (course: { id: string }): string | null => (course.id ? `/courses/${course.id}` : null);
