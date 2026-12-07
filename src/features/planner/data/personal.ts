/** Calendar events that belong to no course show under this stand-in, so every item can carry a course. */
export const PERSONAL_COURSE = { id: "", code: "Personal", name: "Personal", color: "#64748b" } as const;

/** Where a course item links: its course page, or nowhere for a personal event. */
export const courseHref = (course: { id: string }): string | null => (course.id ? `/courses/${course.id}` : null);
