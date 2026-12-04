/** The Statistics page's scope: one semester (the default) or the whole college career. */

/** The value the sections receive in place of a semester id when the student chose "All semesters". */
export const ALL_SEMESTERS = "all";

export const isAllSemesters = (semesterId: string | undefined | null): boolean => semesterId === ALL_SEMESTERS;
