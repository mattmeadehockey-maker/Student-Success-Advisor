/** Kept apart from the database code so client components (the entry dialog) can import it. */

/** The tags offered as chips. A student can also type their own. */
export const JOURNAL_TAGS = [
  "Busy week",
  "Light week",
  "Travel",
  "Sick",
  "Team/sports",
  "Work shift",
  "Exam cluster",
  "Personal",
] as const;

export const JOURNAL_NOTE_MAX = 500;
export const JOURNAL_TAG_MAX = 30;
/** More than any student has courses; stops a hand-made request from attaching thousands. */
export const JOURNAL_COURSES_MAX = 30;
/** A cap so one account can't fill the database with notes. */
export const JOURNAL_ENTRIES_MAX = 1000;

/** An event can span at most this many days, and start at most this many days from now. */
export const JOURNAL_EVENT_MAX_DAYS = 120;
export const JOURNAL_EVENT_MAX_AHEAD_DAYS = 366;

export const IMPACT_LABEL = { positive: "Helped", neutral: "No effect", negative: "Hurt" } as const;
